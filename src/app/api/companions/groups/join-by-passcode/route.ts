import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createFriendCode } from "@/lib/friend-code";
import { maskAccount } from "@/lib/format";

const PASSCODE_RE = /^\d{4}$/;
const GROUP_NAME_MAX = 24;

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const body = await request.json().catch(() => null);
  const passcode =
    typeof body?.passcode === "string" ? body.passcode.trim() : "";
  if (!PASSCODE_RE.test(passcode)) {
    return NextResponse.json(
      { error: "口令必须是 4 位数字" },
      { status: 400 },
    );
  }

  const groupName =
    typeof body?.groupName === "string"
      ? body.groupName.trim().slice(0, GROUP_NAME_MAX)
      : "";

  // 校验当前用户存在（避免 session 残留但用户已被删）
  const me = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, nickname: true, phone: true, email: true },
  });
  if (!me) {
    return NextResponse.json({ error: "账号不存在" }, { status: 401 });
  }
  const myName =
    me.nickname?.trim() || maskAccount(me.phone ?? me.email) || "旅行者";

  const now = new Date();
  const group = await prisma.tripGroup.findFirst({
    where: {
      passcode,
      passcodeExpiresAt: { gt: now },
    },
    select: { id: true, name: true },
  });

  if (group) {
    // 已存在 → 尝试加入
    const existingMember = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId } },
      select: { role: true },
    });
    if (existingMember) {
      // 已在群里，直接返回群 ID
      return NextResponse.json({ groupId: group.id, joined: false });
    }

    const { joinedId } = await prisma.$transaction(async (tx) => {
      const member = await tx.groupMember.create({
        data: { groupId: group.id, userId, role: "member" },
        select: { id: true },
      });
      await tx.groupMessage.create({
        data: {
          groupId: group.id,
          senderId: null,
          type: "system",
          content: `欢迎 ${myName} 加入群聊`,
        },
      });
      return { joinedId: member.id };
    });

    return NextResponse.json({
      groupId: group.id,
      joined: true,
      memberId: joinedId,
    });
  }

  // 不存在 → 创建新群
  const name = groupName || `${myName} 的面对面群`;
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000); // 30 分钟

  const { newGroupId } = await prisma.$transaction(async (tx) => {
    // inviteCode 也得唯一，复用好友码生成器
    let inviteCode = createFriendCode();
    let retries = 0;
    while (retries < 3) {
      const dup = await tx.tripGroup.findUnique({
        where: { inviteCode },
        select: { id: true },
      });
      if (!dup) break;
      inviteCode = createFriendCode();
      retries += 1;
    }

    const created = await tx.tripGroup.create({
      data: {
        name,
        ownerId: userId,
        inviteCode,
        passcode,
        passcodeExpiresAt: expiresAt,
      },
      select: { id: true },
    });
    await tx.groupMember.create({
      data: { groupId: created.id, userId, role: "owner" },
    });
    await tx.groupMessage.create({
      data: {
        groupId: created.id,
        senderId: null,
        type: "system",
        content: `群聊已创建，${myName} 是群主`,
      },
    });
    return { newGroupId: created.id };
  });

  return NextResponse.json({ groupId: newGroupId, joined: true }, { status: 201 });
}
