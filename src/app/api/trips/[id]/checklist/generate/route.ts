import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AiError } from "@/lib/ai/errors";
import { generateChecklist } from "@/lib/ai/checklist";

export const maxDuration = 60;

function getSeason(date: Date | null) {
  const month = (date ?? new Date()).getMonth() + 1;
  if (month >= 3 && month <= 5) return "春";
  if (month >= 6 && month <= 8) return "夏";
  if (month >= 9 && month <= 11) return "秋";
  return "冬";
}

function resolveDestination(trip: {
  destination: string;
  destinations: string | null;
}) {
  if (!trip.destinations) return trip.destination;
  try {
    const parsed = JSON.parse(trip.destinations) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      const names = parsed.filter(
        (item): item is string => typeof item === "string" && item.length > 0,
      );
      if (names.length > 0) return names.join("、");
    }
  } catch {
    // 忽略非法 JSON，回退到 destination
  }
  return trip.destination;
}

/** AI 一键生成行前清单，并批量写入数据库 */
export async function POST(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const trip = await prisma.trip.findFirst({
    where: { id: params.id, userId: session.user.id },
    select: {
      id: true,
      destination: true,
      destinations: true,
      days: true,
      startDate: true,
    },
  });
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  try {
    const result = await generateChecklist({
      destination: resolveDestination(trip),
      days: trip.days,
      season: getSeason(trip.startDate),
    });

    const existing = await prisma.checklistItem.findMany({
      where: { tripId: trip.id },
      select: { text: true },
    });
    const existingTexts = new Set(existing.map((item) => item.text));
    const drafts = result.items.filter((item) => !existingTexts.has(item.text));

    if (drafts.length === 0) {
      return NextResponse.json({
        items: [],
        source: result.source,
        notice: "这些准备项已经在清单里了",
      });
    }

    const created = await prisma.$transaction(
      drafts.map((item) =>
        prisma.checklistItem.create({
          data: {
            tripId: trip.id,
            text: item.text,
            category: item.category,
          },
        }),
      ),
    );

    revalidatePath(`/trips/${trip.id}`);

    return NextResponse.json({
      items: created,
      source: result.source,
      notice: result.notice,
    });
  } catch (error) {
    if (error instanceof AiError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    console.error("[checklist/generate]", error);
    return NextResponse.json(
      { error: "生成清单失败，请稍后再试" },
      { status: 500 },
    );
  }
}
