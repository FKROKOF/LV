import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseGenerateInput } from "@/lib/ai/input";
import { generateItineraries } from "@/lib/ai/generate";
import { AiError } from "@/lib/ai/errors";
import { createNotification } from "@/lib/notifications";

export const maxDuration = 300;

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

  try {
    const { variants, source, notice, retried } =
      await generateItineraries(input);

    const tripTitle =
      input.destinations.length > 1
        ? `${input.destinations.join(" · ")} ${input.days} 日行程`
        : `${input.destination} ${input.days} 日行程`;

    const trip = await prisma.trip.create({
      data: {
        userId: session.user.id,
        title: tripTitle,
        origin: input.origin ?? null,
        destination: input.destination,
        destinations: JSON.stringify(input.destinations),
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
      select: { id: true },
    });

    await createNotification({
      userId: session.user.id,
      type: "trip_generated",
      title: `${tripTitle}方案已生成`,
      content: `已生成 3 个差异化方案${
        source === "mock" ? "（Mock 数据）" : ""
      }，去挑一个最适合你的版本吧。`,
      tripId: trip.id,
    });

    return NextResponse.json({
      tripId: trip.id,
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
