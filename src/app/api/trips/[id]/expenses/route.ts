import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseExpensePayload } from "@/lib/expenses";

/** 新增一笔支出 / 退款 */
export async function POST(
  request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const trip = await prisma.trip.findFirst({
    where: { id: params.id, userId: session.user.id },
    select: { id: true },
  });
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = parseExpensePayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const expense = await prisma.expense.create({
      data: { tripId: params.id, ...parsed.value },
    });

    revalidatePath(`/trips/${params.id}`);
    return NextResponse.json({ expense });
  } catch {
    return NextResponse.json({ error: "记账保存失败" }, { status: 500 });
  }
}
