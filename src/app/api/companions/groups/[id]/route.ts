import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const PROFILE_SELECT = {
  id: true,
  nickname: true,
  phone: true,
  email: true,
  friendCode: true,
  avatarStyle: true,
};

export async function GET(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const membership = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId: params.id, userId } },
    select: { role: true },
  });
  if (!membership) {
    return NextResponse.json(
      { error: "你不在这个行程群里" },
      { status: 403 },
    );
  }

  const group = await prisma.tripGroup.findUnique({
    where: { id: params.id },
    include: {
      trip: { select: { id: true, title: true, destination: true } },
      members: {
        orderBy: [{ role: "desc" }, { joinedAt: "asc" }],
        include: { user: { select: PROFILE_SELECT } },
      },
      _count: { select: { members: true } },
    },
  });
  if (!group) {
    return NextResponse.json(
      { error: "群已解散或不存在" },
      { status: 404 },
    );
  }

  return NextResponse.json({
    id: group.id,
    name: group.name,
    inviteCode: group.inviteCode,
    role: membership.role,
    trip: group.trip,
    memberCount: group._count.members,
    members: group.members.map((member) => ({
      id: member.user.id,
      name:
        member.user.nickname?.trim() ||
        member.user.phone ||
        member.user.email?.split("@")[0] ||
        "旅行者",
      avatarStyle: member.user.avatarStyle,
      friendCode: member.user.friendCode,
      role: member.role,
      joinedAt: member.joinedAt,
    })),
    createdAt: group.createdAt,
  });
}
