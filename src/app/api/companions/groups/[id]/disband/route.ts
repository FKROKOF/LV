import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** 解散群：仅群主可操作，同时删除所有成员关系（删除级联）。 */
export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const group = await prisma.tripGroup.findUnique({
    where: { id: params.id },
    select: { id: true, ownerId: true, name: true },
  });
  if (!group) {
    return NextResponse.json(
      { error: "群已解散或不存在" },
      { status: 404 },
    );
  }
  if (group.ownerId !== userId) {
    return NextResponse.json(
      { error: "只有群主可以解散群" },
      { status: 403 },
    );
  }

  await prisma.tripGroup.delete({ where: { id: group.id } });
  return NextResponse.json({ ok: true, name: group.name });
}
