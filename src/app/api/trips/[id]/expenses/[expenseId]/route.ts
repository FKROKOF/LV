import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseExpensePayload } from "@/lib/expenses";

/** 修改一笔账目 */
export async function PATCH(
  request: Request,
  { params }: { params: { id: string; expenseId: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const existing = await prisma.expense.findFirst({
    where: {
      id: params.expenseId,
      tripId: params.id,
      trip: { userId: session.user.id },
    },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "账目不存在" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = parseExpensePayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const expense = await prisma.expense.update({
      where: { id: params.expenseId },
      data: parsed.value,
    });

    revalidatePath(`/trips/${params.id}`);
    return NextResponse.json({ expense });
  } catch {
    return NextResponse.json({ error: "账目修改失败" }, { status: 500 });
  }
}

/** 删除一笔账目 */
export async function DELETE(
  _request: Request,
  { params }: { params: { id: string; expenseId: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const existing = await prisma.expense.findFirst({
    where: {
      id: params.expenseId,
      tripId: params.id,
      trip: { userId: session.user.id },
    },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "账目不存在" }, { status: 404 });
  }

  try {
    await prisma.expense.delete({ where: { id: params.expenseId } });
    revalidatePath(`/trips/${params.id}`);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "账目删除失败" }, { status: 500 });
  }
}
