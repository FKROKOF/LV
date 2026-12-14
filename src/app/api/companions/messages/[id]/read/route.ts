import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** 点开一条站内通知就标已读。只能改「发给自己的」那条。 */
export async function POST(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const result = await prisma.message.updateMany({
    where: { id: params.id, receiverId: session.user.id },
    data: { isRead: true },
  });

  if (result.count === 0) {
    // 已经读过或者不是自己的消息，都按成功处理，避免前端弹错
    return NextResponse.json({ ok: true, updated: false });
  }

  return NextResponse.json({ ok: true, updated: true });
}
