import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const NICKNAME_MAX = 20;
const BIO_MAX = 80;

export async function PATCH(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  let payload: { nickname?: unknown; bio?: unknown };
  try {
    payload = (await request.json()) as { nickname?: unknown; bio?: unknown };
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  const rawNickname = payload.nickname ?? "";
  const rawBio = payload.bio ?? "";
  if (typeof rawNickname !== "string" || typeof rawBio !== "string") {
    return NextResponse.json({ error: "参数类型不正确" }, { status: 400 });
  }

  const nickname = rawNickname.trim();
  const bio = rawBio.trim();

  if (Array.from(nickname).length > NICKNAME_MAX) {
    return NextResponse.json(
      { error: `昵称不能超过 ${NICKNAME_MAX} 个字符` },
      { status: 400 },
    );
  }
  if (Array.from(bio).length > BIO_MAX) {
    return NextResponse.json(
      { error: `个性签名不能超过 ${BIO_MAX} 个字符` },
      { status: 400 },
    );
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: {
      nickname: nickname || null,
      bio: bio || null,
    },
  });

  return NextResponse.json({
    nickname: nickname || null,
    bio: bio || null,
  });
}
