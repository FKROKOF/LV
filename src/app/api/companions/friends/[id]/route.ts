import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** 忽略收到的申请，或撤销自己发出的申请。 */
export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const friendship = await prisma.friendship.findFirst({
    where: {
      id: params.id,
      status: "pending",
      OR: [{ friendId: userId }, { userId }],
    },
    select: { id: true, userId: true, friendId: true },
  });
  if (!friendship) {
    return NextResponse.json(
      { error: "申请不存在或已处理" },
      { status: 404 },
    );
  }

  await prisma.$transaction([
    prisma.friendship.delete({ where: { id: friendship.id } }),
    prisma.message.updateMany({
      where: {
        senderId: friendship.userId,
        receiverId: friendship.friendId,
        type: "friend_request",
        isRead: false,
      },
      data: { isRead: true },
    }),
  ]);

  return NextResponse.json({ ok: true });
}
