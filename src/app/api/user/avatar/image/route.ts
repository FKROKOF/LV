import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AVATAR_IMAGE_PATH } from "@/lib/avatars";

/** 前端已把图片压到 320px，这里再兜一层，防止有人直接调接口塞大图 */
const MAX_BYTES = 600 * 1024;
const DATA_URL_PATTERN =
  /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

/**
 * 上传自定义头像。
 *
 * 存库而不是存浏览器：头像要跨设备一致，别人在好友列表里也要能看到。
 * 图片单独放 AvatarImage 表，User 的常规查询不会被二进制拖慢。
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const dataUrl = typeof body?.dataUrl === "string" ? body.dataUrl : "";
  const matched = DATA_URL_PATTERN.exec(dataUrl);
  if (!matched) {
    return NextResponse.json(
      { error: "只支持 JPG / PNG / WebP 格式的图片" },
      { status: 400 },
    );
  }

  const [, mime, base64] = matched;
  const buffer = Buffer.from(base64, "base64");
  if (buffer.byteLength === 0) {
    return NextResponse.json({ error: "图片内容为空" }, { status: 400 });
  }
  if (buffer.byteLength > MAX_BYTES) {
    return NextResponse.json(
      { error: "图片过大，请换一张或重新选择" },
      { status: 400 },
    );
  }

  const userId = session.user.id;
  await prisma.avatarImage.upsert({
    where: { userId },
    create: { userId, mime, data: buffer },
    update: { mime, data: buffer },
  });

  // 时间戳让浏览器丢弃旧缓存，换成新图立刻生效
  const avatarStyle = `${AVATAR_IMAGE_PATH}${userId}?v=${Date.now()}`;
  await prisma.user.update({
    where: { id: userId },
    data: { avatarStyle },
  });

  return NextResponse.json({ avatarStyle });
}
