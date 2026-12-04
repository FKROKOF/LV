import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAvatarStyle } from "@/lib/avatars";

export async function PATCH(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const avatarStyle = body?.avatarStyle;
  if (!isAvatarStyle(avatarStyle)) {
    return NextResponse.json({ error: "无效的头像风格" }, { status: 400 });
  }

  const user = await prisma.user.update({
    where: { id: session.user.id },
    data: { avatarStyle },
    select: { avatarStyle: true },
  });

  return NextResponse.json(user);
}
