import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { maskAccount } from "@/lib/format";

const PROFILE_SELECT = {
  id: true,
  nickname: true,
  phone: true,
  email: true,
  avatarStyle: true,
};

const MAX_CONTENT = 1000;

/** 只有互为好友（accepted）才能聊天，否则任何人都能给任意 userId 发消息。 */
async function areFriends(me: string, other: string) {
  if (me === other) return false;
  const row = await prisma.friendship.findFirst({
    where: {
      status: "accepted",
      OR: [
        { userId: me, friendId: other },
        { userId: other, friendId: me },
      ],
    },
    select: { id: true },
  });
  return Boolean(row);
}

function toClientMessage(
  row: {
    id: string;
    content: string;
    createdAt: Date;
    senderId: string;
    sender: {
      id: string;
      nickname: string | null;
      phone: string | null;
      email: string | null;
      avatarStyle: string;
    } | null;
  },
  userId: string,
) {
  return {
    id: row.id,
    content: row.content,
    createdAt: row.createdAt,
    senderId: row.senderId,
    sender: row.sender
      ? {
          id: row.sender.id,
          name:
            row.sender.nickname?.trim() ||
            maskAccount(row.sender.phone ?? row.sender.email),
          avatarStyle: row.sender.avatarStyle,
        }
      : null,
    mine: row.senderId === userId,
  };
}

export async function GET(
  _request: Request,
  { params }: { params: { friendId: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;
  const friendId = params.friendId;

  if (!(await areFriends(userId, friendId))) {
    return NextResponse.json({ error: "你们还不是旅伴" }, { status: 403 });
  }

  const messages = await prisma.directMessage.findMany({
    where: {
      OR: [
        { senderId: userId, receiverId: friendId },
        { senderId: friendId, receiverId: userId },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: 200,
    include: { sender: { select: PROFILE_SELECT } },
  });

  // 打开会话就算读完了：只把「对方发给我」的未读清掉
  const hasUnread = messages.some(
    (m) => m.receiverId === userId && !m.isRead,
  );
  if (hasUnread) {
    await prisma.directMessage.updateMany({
      where: { senderId: friendId, receiverId: userId, isRead: false },
      data: { isRead: true },
    });
  }

  return NextResponse.json(messages.map((m) => toClientMessage(m, userId)));
}

export async function POST(
  request: Request,
  { params }: { params: { friendId: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;
  const friendId = params.friendId;

  if (!(await areFriends(userId, friendId))) {
    return NextResponse.json({ error: "你们还不是旅伴" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const content =
    typeof body?.content === "string" ? body.content.trim() : "";
  if (!content) {
    return NextResponse.json({ error: "消息不能为空" }, { status: 400 });
  }
  if (content.length > MAX_CONTENT) {
    return NextResponse.json(
      { error: `消息不能超过 ${MAX_CONTENT} 字` },
      { status: 400 },
    );
  }

  const created = await prisma.directMessage.create({
    data: { senderId: userId, receiverId: friendId, content },
    include: { sender: { select: PROFILE_SELECT } },
  });

  return NextResponse.json(toClientMessage(created, userId), { status: 201 });
}
