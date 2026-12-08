import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyFinalizePayload } from "@/lib/ai/background";
import { syncTripVisitState } from "@/lib/trip-state";

/**
 * 后台生成函数的回写入口。
 *
 * 只接受带合法 HMAC 签名的请求（签名由 /api/trips/generate 用
 * NEXTAUTH_SECRET 生成），因此不需要用户会话。写库逻辑与原先
 * 同步生成时保持一致。
 */

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const payload = verifyFinalizePayload(body);
  if (!payload) {
    return NextResponse.json({ error: "无效的回写请求" }, { status: 401 });
  }

  const trip = await prisma.trip.findFirst({
    where: { id: payload.tripId, userId: payload.userId },
    select: { id: true },
  });
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  const markFailed = async () => {
    await prisma.trip.updateMany({
      where: { id: trip.id, status: "generating" },
      data: { status: "failed" },
    });
  };

  if (!payload.ok) {
    console.error(
      "[trips/finalize] 生成失败",
      trip.id,
      payload.message ?? "(无错误信息)",
    );
    await markFailed();
    return NextResponse.json({ ok: true });
  }

  const variants = payload.result?.variants;
  if (!Array.isArray(variants) || variants.length === 0) {
    await markFailed();
    return NextResponse.json({ ok: true });
  }

  // 幂等：后台函数出错会被 Netlify 自动重试，避免重复写入
  const existing = await prisma.itinerary.count({ where: { tripId: trip.id } });
  if (existing > 0) {
    return NextResponse.json({ ok: true, duplicated: true });
  }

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

  return NextResponse.json({ ok: true });
}
