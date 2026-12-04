import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const body = await request.json().catch(() => null);
  const targetId =
    typeof body?.targetId === "string" ? body.targetId.trim() : "";
  if (!targetId) {
    return NextResponse.json({ error: "缺少目标旅伴" }, { status: 400 });
  }
  if (targetId === userId) {
    return NextResponse.json({ error: "不能添加自己为旅伴" }, { status: 400 });
  }

  const limit = checkRateLimit(`friend-request:${userId}`, {
    limit: 20,
    windowMs: 60 * 60 * 1000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `操作太频繁，请 ${limit.retryAfterSeconds} 秒后再试` },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const [me, target] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { friendCode: true },
    }),
    prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true },
    }),
  ]);
  if (!me) {
    return NextResponse.json({ error: "账号不存在" }, { status: 401 });
  }
  if (!target) {
    return NextResponse.json({ error: "对方账号不存在" }, { status: 404 });
  }

  const existing = await prisma.friendship.findFirst({
    where: {
      OR: [
        { userId, friendId: targetId },
        { userId: targetId, friendId: userId },
      ],
    },
    select: { userId: true, status: true },
  });

  if (existing) {
    if (existing.status === "accepted") {
      return NextResponse.json({ error: "你们已经是旅伴了" }, { status: 409 });
    }
    if (existing.userId === userId) {
      return NextResponse.json(
        { error: "好友申请已发送，等待对方同意" },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "对方已向你发送申请，请到消息里处理" },
      { status: 409 },
    );
  }

  const friendship = await prisma.$transaction(async (tx) => {
    const created = await tx.friendship.create({
      data: { userId, friendId: targetId },
      select: { id: true },
    });
    await tx.message.create({
      data: {
        senderId: userId,
        receiverId: targetId,
        type: "friend_request",
        content: JSON.stringify({
          friendshipId: created.id,
          friendCode: me.friendCode,
        }),
      },
    });
    return created;
  });

  return NextResponse.json(
    { ok: true, friendshipId: friendship.id },
    { status: 201 },
  );
}
