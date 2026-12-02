/** 旅行记账：分类常量、净支出聚合与接口入参校验 */

export const EXPENSE_CATEGORIES = [
  "餐饮",
  "交通",
  "住宿",
  "门票",
  "购物",
  "娱乐",
  "其他",
] as const;

export type ExpenseType = "expense" | "refund";

export type ExpenseSummary = {
  totalExpense: number;
  totalRefund: number;
  net: number;
  perPerson: number;
  budget: number | null;
  remaining: number | null;
};

export function summarizeExpenses(
  expenses: { type: string; amount: number }[],
  headcount: number,
  budget: number | null,
): ExpenseSummary {
  let totalExpense = 0;
  let totalRefund = 0;

  for (const expense of expenses) {
    if (expense.type === "refund") {
      totalRefund += expense.amount;
    } else {
      totalExpense += expense.amount;
    }
  }

  const net = round2(totalExpense - totalRefund);
  const people = Math.max(1, headcount);

  return {
    totalExpense: round2(totalExpense),
    totalRefund: round2(totalRefund),
    net,
    perPerson: round2(net / people),
    budget,
    remaining: budget == null ? null : round2(budget - net),
  };
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

/** 金额展示：负数显示为 - ¥25.00 */
export function formatCurrency(value: number) {
  const absolute = Math.abs(value).toFixed(2);
  const [integer, decimal] = absolute.split(".");
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${value < 0 ? "-" : ""}¥${grouped}.${decimal}`;
}

export type ExpensePayload = {
  type: ExpenseType;
  title: string;
  amount: number;
  category: string;
  region: string;
  payer: string;
  date: Date;
  note: string | null;
};

type ParseResult =
  | { ok: true; value: ExpensePayload }
  | { ok: false; error: string };

function readText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

/** 新增 / 修改记账的入参校验，接口层共用 */
export function parseExpensePayload(body: unknown): ParseResult {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "参数格式不正确" };
  }

  const record = body as Record<string, unknown>;

  const type =
    record.type === "refund"
      ? "refund"
      : record.type === "expense"
        ? "expense"
        : null;
  if (!type) {
    return { ok: false, error: "收支类型不正确" };
  }

  const rawAmount =
    typeof record.amount === "number" ? record.amount : Number(record.amount);
  if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
    return { ok: false, error: "金额必须大于 0" };
  }
  if (rawAmount > 1_000_000_000) {
    return { ok: false, error: "金额超出范围" };
  }

  const title = readText(record.title, 60);
  if (!title) {
    return { ok: false, error: "请填写消费项目" };
  }

  const category = readText(record.category, 30);
  if (!category) {
    return { ok: false, error: "请选择消费分类" };
  }
  if (!(EXPENSE_CATEGORIES as readonly string[]).includes(category)) {
    return { ok: false, error: "消费分类不正确" };
  }

  const region = readText(record.region, 40);
  if (!region) {
    return { ok: false, error: "请填写区域" };
  }

  const payer = readText(record.payer, 30);
  if (!payer) {
    return { ok: false, error: "请填写付款人" };
  }

  const rawDate = typeof record.date === "string" ? record.date : "";
  const date = rawDate ? new Date(rawDate) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return { ok: false, error: "付款日期不正确" };
  }

  const note = readText(record.note, 200) || null;

  return {
    ok: true,
    value: {
      type,
      title,
      amount: round2(rawAmount),
      category,
      region,
      payer,
      date,
      note,
    },
  };
}
