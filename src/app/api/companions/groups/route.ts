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

  // 建群时直接勾选好友拉进来：只允许拉「已是好友」的人，避免被当成任意加人群
  const rawMemberIds: unknown[] = Array.isArray(body?.memberIds)
    ? body.memberIds
    : [];
  const candidateIds = Array.from(
    new Set(
      rawMemberIds.filter(
        (value): value is string =>
          typeof value === "string" &&
          value.trim().length > 0 &&
          value !== userId,
      ),
    ),
  ).slice(0, 30);

  let memberIds: string[] = [];
  if (candidateIds.length > 0) {
    const friendRows = await prisma.friendship.findMany({
      where: {
        status: "accepted",
        OR: [
          { userId, friendId: { in: candidateIds } },
          { friendId: userId, userId: { in: candidateIds } },
        ],
      },
      select: { userId: true, friendId: true },
    });
    memberIds = Array.from(
      new Set(
        friendRows.map((row) =>
          row.userId === userId ? row.friendId : row.userId,
        ),
      ),
    );
  }

  const group = await prisma.$transaction(async (tx) => {
    const created = await tx.tripGroup.create({
      data: { name, ownerId: userId, inviteCode, tripId },
      select: { id: true, name: true, inviteCode: true },
    });
    await tx.groupMember.create({
      data: { groupId: created.id, userId, role: "owner" },
    });
    if (memberIds.length > 0) {
      await tx.groupMember.createMany({
        data: memberIds.map((memberId) => ({
          groupId: created.id,
          userId: memberId,
          role: "member",
        })),
        skipDuplicates: true,
      });
      // 被拉进群的人会在「通知」里收到一条群邀请
      await tx.message.createMany({
        data: memberIds.map((memberId) => ({
          senderId: userId,
          receiverId: memberId,
          type: "group_invite",
          content: JSON.stringify({
            groupId: created.id,
            groupName: created.name,
            note: `群主把你拉进了「${created.name}」`,
          }),
        })),
      });
      await tx.groupMessage.create({
        data: {
          groupId: created.id,
          senderId: null,
          type: "system",
          content: `${
            memberIds.length + 1
          } 位伙伴一起加入了「${created.name}」`,
        },
      });
    }
    return created;
  });

  return NextResponse.json(
    { ok: true, group, invited: memberIds.length },
    { status: 201 },
  );
}
