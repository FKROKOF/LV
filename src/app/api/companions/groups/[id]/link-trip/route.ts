import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function requireGroupMember(groupId: string, userId: string) {
  return prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
    select: { role: true },
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const membership = await requireGroupMember(params.id, userId);
  if (!membership) {
    return NextResponse.json({ error: "你不在这个群里" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const tripId =
    typeof body?.tripId === "string" && body.tripId.length > 0
      ? body.tripId
      : null;

  if (tripId) {
    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      select: { id: true, userId: true, title: true, destination: true },
    });
    if (!trip) {
      return NextResponse.json(
        { error: "行程不存在或已删除" },
        { status: 404 },
      );
    }
    if (trip.userId !== userId) {
      return NextResponse.json(
        { error: "只能关联自己的行程" },
        { status: 400 },
      );
    }
    const updated = await prisma.tripGroup.update({
      where: { id: params.id },
      data: { tripId: trip.id },
      include: { trip: { select: { id: true, title: true, destination: true } } },
    });
    return NextResponse.json({ ok: true, trip: updated.trip });
  }

  // 传 null 表示解绑
  const updated = await prisma.tripGroup.update({
    where: { id: params.id },
    data: { tripId: null },
    include: { trip: { select: { id: true, title: true, destination: true } } },
  });
  return NextResponse.json({ ok: true, trip: updated.trip });
}
