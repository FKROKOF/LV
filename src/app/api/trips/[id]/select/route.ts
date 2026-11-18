import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createNotification } from "@/lib/notifications";

export async function POST(
  request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const itineraryId =
    typeof body?.itineraryId === "string" ? body.itineraryId : "";
  if (!itineraryId) {
    return NextResponse.json({ error: "缺少方案 ID" }, { status: 400 });
  }

  const trip = await prisma.trip.findFirst({
    where: { id: params.id, userId: session.user.id },
    select: {
      id: true,
      title: true,
      itineraries: { select: { id: true, variantLabel: true } },
    },
  });
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  const target = trip.itineraries.find((item) => item.id === itineraryId);
  if (!target) {
    return NextResponse.json({ error: "方案不属于该行程" }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.itinerary.updateMany({
      where: { tripId: trip.id },
      data: { isSelected: false },
    }),
    prisma.itinerary.update({
      where: { id: itineraryId },
      data: { isSelected: true },
    }),
    prisma.trip.update({
      where: { id: trip.id },
      data: { status: "selected" },
    }),
  ]);

  await createNotification({
    userId: session.user.id,
    type: "variant_selected",
    title: `已选择「${trip.title}」方案 ${target.variantLabel}`,
    content: "行程状态已更新，随时可以查看逐日安排、地点定位与当日路线。",
    tripId: trip.id,
  });

  return NextResponse.json({
    ok: true,
    variantLabel: target.variantLabel,
  });
}
