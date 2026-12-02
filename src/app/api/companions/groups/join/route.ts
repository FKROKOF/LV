import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeFriendCode } from "@/lib/friend-code";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const body = await request.json().catch(() => null);
  const raw =
    typeof body?.inviteCode === "string" ? body.inviteCode.trim() : "";
  if (!raw) {
    return NextResponse.json({ error: "请输入群邀请码" }, { status: 400 });
  }

  const group = await prisma.tripGroup.findUnique({
    where: { inviteCode: normalizeFriendCode(raw) },
    select: { id: true, name: true },
  });
  if (!group) {
    return NextResponse.json(
      { error: "邀请码无效或群已解散" },
      { status: 404 },
    );
  }

  const existing = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId: group.id, userId } },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "你已经在这个行程群里了" },
      { status: 409 },
    );
  }

  await prisma.groupMember.create({
    data: { groupId: group.id, userId, role: "member" },
  });

  return NextResponse.json({ ok: true, group });
}
