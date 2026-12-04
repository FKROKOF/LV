import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const PROFILE_SELECT = {
  id: true,
  nickname: true,
  phone: true,
  email: true,
  avatarStyle: true,
};

function requireGroupWithMembers(groupId: string, userId: string) {
  return prisma.tripGroup.findUnique({
    where: { id: groupId },
    include: {
      members: {
        include: { user: { select: PROFILE_SELECT } },
      },
    },
  }).then(async (group) => {
    if (!group) return null;
    const isMember = group.members.some((m) => m.userId === userId);
    if (!isMember) return null;
    return group;
  });
}

/** 结算：把每笔支出按参与平摊成员均分，得到每个成员的净收支 */
function buildSettlement(
  expenses: Array<{
    payerId: string;
    amount: number;
    splitMembers: string[];
  }>,
) {
  const balances: Record<string, number> = {};
  for (const exp of expenses) {
    if (!exp.splitMembers.length) continue;
    const share = exp.amount / exp.splitMembers.length;
    for (const memberId of exp.splitMembers) {
      balances[memberId] = (balances[memberId] ?? 0) - share;
    }
    balances[exp.payerId] = (balances[exp.payerId] ?? 0) + exp.amount;
  }
  // 归零到 0.01 精度
  for (const k of Object.keys(balances)) {
    if (Math.abs(balances[k]) < 0.01) balances[k] = 0;
  }
  // 贪心结算：正数（应收）→ 负数（应付）
  const creditors: Array<{ id: string; amount: number }> = [];
  const debtors: Array<{ id: string; amount: number }> = [];
  for (const [id, v] of Object.entries(balances)) {
    if (v > 0.01) creditors.push({ id, amount: v });
    else if (v < -0.01) debtors.push({ id, amount: -v });
  }
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const settlements: Array<{
    fromId: string;
    toId: string;
    amount: number;
  }> = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amount, creditors[j].amount);
    settlements.push({
      fromId: debtors[i].id,
      toId: creditors[j].id,
      amount: Math.round(pay * 100) / 100,
    });
    debtors[i].amount -= pay;
    creditors[j].amount -= pay;
    if (debtors[i].amount < 0.01) i++;
    if (creditors[j].amount < 0.01) j++;
  }

  const totalAmount = expenses.reduce((sum, e) => sum + e.amount, 0);
  return { balances, settlements, totalAmount };
}

export async function GET(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const group = await requireGroupWithMembers(params.id, userId);
  if (!group) {
    return NextResponse.json({ error: "你不在这个群里" }, { status: 403 });
  }

  const expenses = await prisma.groupExpense.findMany({
    where: { groupId: params.id },
    orderBy: { date: "desc" },
    include: { payer: { select: PROFILE_SELECT } },
  });

  const memberMap = new Map(
    group.members.map((m) => [m.userId, m.user]),
  );

  const serialized = expenses.map((e) => {
    const splitMembers: string[] = JSON.parse(
      e.splitMembers || "[]",
    );
    return {
      id: e.id,
      amount: e.amount,
      category: e.category,
      description: e.description,
      date: e.date,
      createdAt: e.createdAt,
      payerId: e.payerId,
      payer: memberMap.get(e.payerId)
        ? {
            id: memberMap.get(e.payerId)!.id,
            nickname: memberMap.get(e.payerId)!.nickname,
            avatarStyle: memberMap.get(e.payerId)!.avatarStyle,
          }
        : null,
      splitMembers,
    };
  });

  const settlement = buildSettlement(
    serialized.map((e) => ({
      payerId: e.payerId,
      amount: e.amount,
      splitMembers: e.splitMembers,
    })),
  );

  return NextResponse.json({
    expenses: serialized,
    memberCount: group.members.length,
    settlement: {
      balances: settlement.balances,
      settlements: settlement.settlements,
      totalAmount: settlement.totalAmount,
    },
  });
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const group = await requireGroupWithMembers(params.id, userId);
  if (!group) {
    return NextResponse.json({ error: "你不在这个群里" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const amount = Number(body?.amount);
  const payerId = typeof body?.payerId === "string" ? body.payerId : userId;
  const description =
    typeof body?.description === "string" ? body.description.trim() : "";
  const category =
    typeof body?.category === "string" ? body.category.trim() : "";
  const dateRaw = body?.date as string | undefined;
  const splitMembersRaw = body?.splitMembers as unknown;

  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json(
      { error: "金额必须大于 0" },
      { status: 400 },
    );
  }

  const date = dateRaw ? new Date(dateRaw) : new Date();
  if (Number.isNaN(date.getTime())) {
    return NextResponse.json({ error: "日期格式不正确" }, { status: 400 });
  }

  const allMemberIds = new Set(group.members.map((m) => m.userId));
  if (!allMemberIds.has(payerId)) {
    return NextResponse.json(
      { error: "付款人必须是群成员" },
      { status: 400 },
    );
  }

  let splitMembers: string[] = [];
  if (Array.isArray(splitMembersRaw) && splitMembersRaw.length > 0) {
    splitMembers = splitMembersRaw.filter(
      (id) => typeof id === "string" && allMemberIds.has(id),
    );
  }
  if (splitMembers.length === 0) splitMembers = group.members.map((m) => m.userId);

  const created = await prisma.groupExpense.create({
    data: {
      groupId: params.id,
      payerId,
      amount,
      category,
      description,
      date,
      splitMembers: JSON.stringify(splitMembers),
    },
  });

  return NextResponse.json({ id: created.id }, { status: 201 });
}
