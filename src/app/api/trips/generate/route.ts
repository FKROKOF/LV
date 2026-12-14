import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseGenerateInput } from "@/lib/ai/input";
import { generateItineraries } from "@/lib/ai/generate";
import { AiError } from "@/lib/ai/errors";
import { createGenerateJob } from "@/lib/ai/background";
import { syncTripVisitState } from "@/lib/trip-state";

/**
 * 一键生成行程。
 *
 * 线上（Netlify）走异步：建好 trip 后把参数签名投递给 background
 * function，立刻返回 tripId，前端到 /trips/[id]/variants 轮询进度。
 * 原因：Next.js API Route 实测 30.87 秒被平台掐断，而 7 天以上的
 * 三套方案单次生成必然超过 30 秒；background function 上限 15 分钟。
 *
 * 本地开发没有 /.netlify/functions，自动降级为同步生成，行为与改造前一致。
 */

/** 在 Vercel 上有效，Netlify 会忽略这个字段 */
export const maxDuration = 300;

const BACKGROUND_PATH = "/.netlify/functions/generate-trip-background";
const TRIGGER_TIMEOUT_MS = 8000;

function resolveSiteUrl(requestUrl: string): string {
  const configured =
    process.env.URL?.trim() || process.env.DEPLOY_PRIME_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return new URL(requestUrl).origin;
}

/**
 * 是否跑在 Netlify 函数运行时。
 *
 * 原先只判断 `process.env.NETLIFY === "true"`，但该变量只在构建阶段
 * 可靠，函数运行时并不保证存在——线上实测因此走进同步分支，7 天
 * 行程依旧在 30 秒被掐断。这里改用平台必然注入的几个信号兜底。
 */
function isServerlessRuntime(): boolean {
  return (
    process.env.NETLIFY === "true" ||
    Boolean(process.env.SITE_ID) ||
    Boolean(process.env.LAMBDA_TASK_ROOT) ||
    Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME)
  );
}

async function postJob(
  url: string,
  job: ReturnType<typeof createGenerateJob>,
): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(job),
      signal: AbortSignal.timeout(TRIGGER_TIMEOUT_MS),
    });
    // background function 正常返回 202；2xx 都算触发成功
    if (response.ok) return true;
    console.error(
      "[trips/generate] 后台函数拒绝请求",
      url,
      response.status,
      (await response.text().catch(() => "")).slice(0, 200),
    );
    return false;
  } catch (error) {
    console.error("[trips/generate] 后台函数触发失败", url, error);
    return false;
  }
}

async function triggerBackgroundGeneration(
  requestUrl: string,
  job: ReturnType<typeof createGenerateJob>,
): Promise<boolean> {
  const origin = new URL(requestUrl).origin;
  const configured = resolveSiteUrl(requestUrl);
  const candidates =
    configured === origin
      ? [`${origin}${BACKGROUND_PATH}`]
      : [`${configured}${BACKGROUND_PATH}`, `${origin}${BACKGROUND_PATH}`];

  for (const url of candidates) {
    if (await postJob(url, job)) return true;
  }
  return false;
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = parseGenerateInput(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const input = parsed.value;
  const tripTitle =
    input.destinations.length > 1
      ? `${input.destinations.join(" · ")} ${input.days} 日行程`
      : `${input.destination} ${input.days} 日行程`;
  let tripId: string | null = null;

  try {
    const trip = await prisma.trip.create({
      data: {
        userId: session.user.id,
        title: tripTitle,
        origin: input.origin ?? null,
        destination: input.destination,
        destinations: JSON.stringify(input.destinations),
        destRegions: input.destRegions?.length
          ? JSON.stringify(input.destRegions)
          : null,
        days: input.days,
        budget: input.budget,
        budgetAmount: input.budgetAmount,
        startDate: input.startDate ? new Date(input.startDate) : null,
        endDate: input.endDate ? new Date(input.endDate) : null,
        durationDays: input.durationDays ?? input.days,
        durationNights: input.durationNights ?? Math.max(0, input.days - 1),
        arrivalTimeSlot: input.arrivalTimeSlot ?? null,
        departureTimeSlot: input.departureTimeSlot ?? null,
        arrivalExactTime: input.arrivalExactTime ?? null,
        departureExactTime: input.departureExactTime ?? null,
        hotelNeed: input.hotelNeed ?? "need_recommend",
        hotelDetails: input.hotelDetails ?? null,
        hotelAddress: input.hotelAddress ?? null,
        hotelLat: input.hotelLat ?? null,
        hotelLng: input.hotelLng ?? null,
        travelKeywords: JSON.stringify(input.travelKeywords ?? []),
        travelPace: input.travelPace ?? "moderate",
        transportPreference: input.transportPreference ?? "ai_recommend",
        adults: input.adults,
        children: input.children,
        preferences: JSON.stringify(input.preferences),
        customRequirements: input.customRequirements ?? null,
        status: "generating",
      },
      select: { id: true },
    });
    tripId = trip.id;

    if (isServerlessRuntime()) {
      const job = createGenerateJob(trip.id, session.user.id, input);
      const triggered = await triggerBackgroundGeneration(request.url, job);
      if (triggered) {
        return NextResponse.json({
          tripId: trip.id,
          status: "generating",
          mode: "background",
        });
      }
      // 触发失败：短行程同步兜底还可能落在 30 秒内，长行程必然超时，
      // 与其让用户白等 30 秒再看平台报错，不如立刻给出可重试的提示。
      if (input.days > 3) {
        await prisma.trip
          .deleteMany({
            where: {
              id: trip.id,
              userId: session.user.id,
              status: "generating",
            },
          })
          .catch(() => undefined);
        return NextResponse.json(
          { error: "生成服务暂时不可用，请稍后重试" },
          { status: 503 },
        );
      }
      console.warn(
        "[trips/generate] 后台触发失败，降级为同步生成 trip=",
        trip.id,
      );
    }

    const { variants, source, notice, retried } =
      await generateItineraries(input);

    await prisma.$transaction(async (tx) => {
      await tx.trip.update({
        where: { id: trip.id },
        data: {
          status: "pending_selection",
          itineraries: {
            create: variants.map((variant) => ({
              variantLabel: variant.variantLabel,
              summary: variant.summary,
              days: JSON.stringify(variant.days),
              places: {
                create: variant.days.flatMap((day) =>
                  day.timeBlocks
                    .map((block, index) => ({ block, index }))
                    .filter(({ block }) => block.placeName.trim().length > 0)
                    .map(({ block, index }) => ({
                      dayIndex: day.dayIndex,
                      sortOrder: index,
                      name: block.placeName,
                      category: block.placeCategory,
                      notes: block.notes,
                    })),
                ),
              },
            })),
          },
        },
      });
      await syncTripVisitState(trip.id, tx);
    });

    return NextResponse.json({
      tripId: trip.id,
      status: "pending_selection",
      mode: "inline",
      source,
      notice,
      retried: retried ?? false,
      variants: variants.map((variant) => ({
        variantLabel: variant.variantLabel,
        summary: variant.summary,
        placeCount: variant.days.reduce(
          (total, day) =>
            total +
            day.timeBlocks.filter((block) => block.placeName.trim().length > 0)
              .length,
          0,
        ),
        days: variant.days.map((day) => ({
          dayIndex: day.dayIndex,
          theme: day.theme,
        })),
      })),
    });
  } catch (error) {
    if (tripId) {
      try {
        await prisma.trip.deleteMany({
          where: {
            id: tripId,
            userId: session.user.id,
            status: "generating",
          },
        });
      } catch (cleanupError) {
        console.error("[trips/generate cleanup]", cleanupError);
      }
    }

    if (error instanceof AiError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    console.error("[trips/generate]", error);
    return NextResponse.json(
      { error: "生成行程失败，请稍后重试" },
      { status: 500 },
    );
  }
}
