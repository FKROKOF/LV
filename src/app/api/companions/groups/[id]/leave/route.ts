import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** 成员退出群。群主不能直接退出，需先把群主转让给他人（后续实现），或由解散接口处理。 */
export async function POST(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const membership = await prisma.groupMember.findUnique({
    where: { groupId_userId: { groupId: params.id, userId } },
    include: { group: { select: { id: true, name: true, ownerId: true } } },
  });
  if (!membership) {
    return NextResponse.json(
      { error: "你不在这个行程群里" },
      { status: 404 },
    );
  }
  if (membership.role === "owner") {
    return NextResponse.json(
      { error: "群主不能退出，请先转让群主或直接解散群" },
      { status: 400 },
    );
  }

  await prisma.groupMember.delete({
    where: { groupId_userId: { groupId: params.id, userId } },
  });
  return NextResponse.json({ ok: true, name: membership.group.name });
}
