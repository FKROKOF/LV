import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const CHECKLIST_CATEGORIES = ["证件", "电子设备", "衣物", "其他"];

async function findOwnedItem(tripId: string, itemId: string, userId: string) {
  return prisma.checklistItem.findFirst({
    where: { id: itemId, tripId, trip: { userId } },
    select: { id: true },
  });
}

/** 更新清单项：勾选状态 / 文字 / 分类 */
export async function PATCH(
  request: Request,
  { params }: { params: { id: string; itemId: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const existing = await findOwnedItem(params.id, params.itemId, session.user.id);
  if (!existing) {
    return NextResponse.json({ error: "清单项不存在" }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as {
    isCompleted?: unknown;
    text?: unknown;
    category?: unknown;
  } | null;

  const data: { isCompleted?: boolean; text?: string; category?: string } = {};

  if (typeof body?.isCompleted === "boolean") {
    data.isCompleted = body.isCompleted;
  }
  if (typeof body?.text === "string") {
    const text = body.text.trim();
    if (!text) {
      return NextResponse.json({ error: "待办内容不能为空" }, { status: 400 });
    }
    if (text.length > 60) {
      return NextResponse.json({ error: "待办内容不能超过 60 个字" }, { status: 400 });
    }
    data.text = text;
  }
  if (typeof body?.category === "string") {
    if (!CHECKLIST_CATEGORIES.includes(body.category)) {
      return NextResponse.json({ error: "分类不合法" }, { status: 400 });
    }
    data.category = body.category;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "没有需要更新的内容" }, { status: 400 });
  }

  const item = await prisma.checklistItem.update({
    where: { id: params.itemId },
    data,
  });

  revalidatePath(`/trips/${params.id}`);
  return NextResponse.json({ item });
}

/** 删除清单项 */
export async function DELETE(
  _request: Request,
  { params }: { params: { id: string; itemId: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const existing = await findOwnedItem(params.id, params.itemId, session.user.id);
  if (!existing) {
    return NextResponse.json({ error: "清单项不存在" }, { status: 404 });
  }

  await prisma.checklistItem.delete({ where: { id: params.itemId } });

  revalidatePath(`/trips/${params.id}`);
  return NextResponse.json({ ok: true });
}
