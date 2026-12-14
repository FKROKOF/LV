import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * 导航栏红点用的未读总数：私聊未读 + 站内通知未读。
 * 单独开一个极轻接口，让侧边栏/底栏能独立轮询，不必依赖页面重新渲染。
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const [chat, notice] = await Promise.all([
    prisma.directMessage.count({
      where: { receiverId: userId, isRead: false },
    }),
    prisma.message.count({ where: { receiverId: userId, isRead: false } }),
  ]);

  return NextResponse.json(
    { chat, notice, total: chat + notice },
    { headers: { "Cache-Control": "no-store" } },
  );
}
