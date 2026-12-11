import { prisma } from "@/lib/prisma";

/**
 * 读取用户上传的自定义头像。
 *
 * 不校验登录：头像是公开身份（同行旅伴在好友列表、群聊里都能看到），
 * 且 URL 里带不可枚举的 cuid。
 */
export async function GET(
  _request: Request,
  { params }: { params: { userId: string } },
) {
  const avatar = await prisma.avatarImage
    .findUnique({ where: { userId: params.userId } })
    .catch(() => null);

  if (!avatar) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(Buffer.from(avatar.data), {
    headers: {
      "Content-Type": avatar.mime,
      // URL 带 ?v=时间戳，内容变了地址就变了，可以放心长缓存
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
