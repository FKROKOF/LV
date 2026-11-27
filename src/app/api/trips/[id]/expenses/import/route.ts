import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { MAX_BACKUP_ROWS } from "@/lib/expense-backup";
import { parseExpensePayload, type ExpensePayload } from "@/lib/expenses";

/** 批量导入备份账目；逐行校验，跳过格式错误的数据 */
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
  const rows = Array.isArray((body as { rows?: unknown })?.rows)
    ? ((body as { rows: unknown[] }).rows)
    : null;

  if (!rows || rows.length === 0) {
    return NextResponse.json({ error: "没有可导入的数据" }, { status: 400 });
  }
  if (rows.length > MAX_BACKUP_ROWS) {
    return NextResponse.json(
      { error: `单次最多导入 ${MAX_BACKUP_ROWS} 笔` },
      { status: 400 },
    );
  }

  const payloads: ExpensePayload[] = [];
  const errors: { row: number; error: string }[] = [];

  rows.forEach((row, index) => {
    const parsed = parseExpensePayload(row);
    if (parsed.ok) {
      payloads.push(parsed.value);
    } else {
      errors.push({ row: index + 1, error: parsed.error });
    }
  });

  try {
    if (payloads.length > 0) {
      await prisma.$transaction(
        payloads.map((payload) =>
          prisma.expense.create({
            data: { tripId: params.id, ...payload },
          }),
        ),
      );
    }

    revalidatePath(`/trips/${params.id}`);
    return NextResponse.json({
      inserted: payloads.length,
      skipped: errors.length,
      errors: errors.slice(0, 20),
    });
  } catch {
    return NextResponse.json({ error: "导入失败，请稍后重试" }, { status: 500 });
  }
}
