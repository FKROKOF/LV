import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateUniqueGroupInviteCode } from "@/lib/friend-code";

const MAX_NAME_LENGTH = 24;

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const body = await request.json().catch(() => null);
  const name =
    typeof body?.name === "string"
      ? body.name.trim().slice(0, MAX_NAME_LENGTH)
      : "";
  if (!name) {
    return NextResponse.json({ error: "请填写行程群名称" }, { status: 400 });
  }

  const tripId =
    typeof body?.tripId === "string" && body.tripId.trim()
      ? body.tripId.trim()
      : null;
  if (tripId) {
    const trip = await prisma.trip.findFirst({
      where: { id: tripId, userId },
      select: { id: true },
    });
    if (!trip) {
      return NextResponse.json({ error: "关联行程不存在" }, { status: 400 });
    }
  }

  const inviteCode = await generateUniqueGroupInviteCode();

  const group = await prisma.$transaction(async (tx) => {
    const created = await tx.tripGroup.create({
      data: { name, ownerId: userId, inviteCode, tripId },
      select: { id: true, name: true, inviteCode: true },
    });
    await tx.groupMember.create({
      data: { groupId: created.id, userId, role: "owner" },
    });
    return created;
  });

  return NextResponse.json({ ok: true, group }, { status: 201 });
}
