import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const friendship = await prisma.friendship.findFirst({
    where: { id: params.id, friendId: userId, status: "pending" },
    select: { id: true, userId: true },
  });
  if (!friendship) {
    return NextResponse.json(
      { error: "申请不存在或已处理" },
      { status: 404 },
    );
  }

  await prisma.$transaction([
    prisma.friendship.update({
      where: { id: friendship.id },
      data: { status: "accepted" },
    }),
    prisma.message.updateMany({
      where: {
        senderId: friendship.userId,
        receiverId: userId,
        type: "friend_request",
        isRead: false,
      },
      data: { isRead: true },
    }),
  ]);

  return NextResponse.json({ ok: true });
}
