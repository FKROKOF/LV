import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { syncTripVisitState } from "@/lib/trip-state";

/**
 * 标记行程完成。
 * 注意：CheckIn 只能由用户主动「添加打卡」产生，这里不再批量写入打卡记录，
 * 否则 AI 生成的地名与攻略备注会被当成回忆混入拾光。
 */
export async function POST(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  try {
    const trip = await prisma.trip.findFirst({
      where: { id: params.id, userId: session.user.id },
      select: { id: true, status: true },
    });
    if (!trip) {
      return NextResponse.json({ error: "行程不存在" }, { status: 404 });
    }

    if (trip.status === "completed") {
      return NextResponse.json({ alreadyCompleted: true });
    }

    await prisma.$transaction(async (tx) => {
      await tx.trip.update({
        where: { id: trip.id },
        data: { status: "completed" },
      });
      await syncTripVisitState(trip.id, tx);
    });

    return NextResponse.json({ alreadyCompleted: false });
  } catch (error) {
    console.error("[trip-complete]", error);
    return NextResponse.json(
      { error: "完成行程失败，请稍后重试" },
      { status: 500 },
    );
  }
}
