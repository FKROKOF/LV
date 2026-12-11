/**
 * 旅行记账备份：JSON / CSV 序列化与解析。
 * 导出结构带版本号，导入同时兼容 JSON 与 CSV（中英文表头）。
 */

import { toDateKey } from "@/lib/format";

export const EXPENSE_BACKUP_VERSION = 1;
export const MAX_BACKUP_ROWS = 1000;

export type BackupExpense = {
  type: "expense" | "refund";
  title: string;
  amount: number;
  category: string;
  region: string;
  payer: string;
  date: string;
  note: string | null;
};

type BackupMeta = {
  tripId: string;
  tripTitle: string;
};

function isoDate(value: string) {
  return toDateKey(value);
}

export function toBackupJson(expenses: BackupExpense[], meta: BackupMeta) {
  return JSON.stringify(
    {
      app: "Bovue",
      version: EXPENSE_BACKUP_VERSION,
      tripId: meta.tripId,
      tripTitle: meta.tripTitle,
      exportedAt: new Date().toISOString(),
      expenses: expenses.map((expense) => ({
        ...expense,
        date: isoDate(expense.date),
      })),
    },
    null,
    2,
  );
}

function escapeCsvCell(value: string) {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function toBackupCsv(expenses: BackupExpense[]) {
  const header = [
    "收支类型",
    "消费项目",
    "金额",
    "分类",
    "区域",
    "付款人",
    "付款日期",
    "备注",
  ];
  const rows = expenses.map((expense) => [
    expense.type === "refund" ? "退款" : "支出",
    expense.title,
    expense.amount.toFixed(2),
    expense.category,
    expense.region,
    expense.payer,
    isoDate(expense.date),
    expense.note ?? "",
  ]);

  return `\uFEFF${[header, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(","))
    .join("\r\n")}`;
}

const HEADER_ALIASES: Record<string, string> = {
  收支类型: "type",
  类型: "type",
  type: "type",
  消费项目: "title",
  项目: "title",
  名称: "title",
  title: "title",
  金额: "amount",
  amount: "amount",
  分类: "category",
  category: "category",
  区域: "region",
  region: "region",
  付款人: "payer",
  "付款/收款人": "payer",
  payer: "payer",
  付款日期: "date",
  日期: "date",
  date: "date",
  备注: "note",
  note: "note",
};

function normalizeHeader(value: string) {
  return value.replace(/^\uFEFF/, "").trim();
}

/** 解析 CSV 为二维数组，支持引号包裹与转义 */
function parseCsvTable(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((item) => item.some((cell) => cell.trim() !== ""));
}

function normalizeType(value: unknown): "expense" | "refund" {
  const type = String(value ?? "").trim().toLowerCase();
  if (["refund", "退款", "收入", "返还"].includes(type)) return "refund";
  return "expense";
}

function cleanAmount(value: unknown) {
  if (typeof value === "number") return value;
  const text = String(value ?? "")
    .replace(/[¥￥,\s]/g, "")
    .trim();
  return text ? Number(text) : 0;
}

function normalizeDate(value: unknown) {
  const text = String(value ?? "").trim();
  return text ? text.replace(/\//g, "-") : text;
}

/** 统一 JSON / CSV 行字段，兼容中英文表头 */
function normalizeRow(raw: Record<string, unknown>) {
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      if (raw[key] !== undefined && raw[key] !== null) return raw[key];
    }
    return undefined;
  };

  return {
    type: normalizeType(pick("type", "收支类型", "类型")),
    title: pick("title", "消费项目", "项目", "名称"),
    amount: cleanAmount(pick("amount", "金额")),
    category: pick("category", "分类"),
    region: pick("region", "区域"),
    payer: pick("payer", "付款人", "付款/收款人"),
    date: normalizeDate(pick("date", "付款日期", "日期")),
    note: pick("note", "备注") ?? null,
  };
}

function parseCsvBackup(text: string): { rows: Record<string, unknown>[] } | { error: string } {
  const table = parseCsvTable(text);
  if (table.length < 2) {
    return { error: "CSV 文件没有可导入的数据行" };
  }

  const headers = table[0].map((header) => {
    const key = normalizeHeader(header);
    return HEADER_ALIASES[key] ?? HEADER_ALIASES[key.toLowerCase()] ?? key;
  });

  if (!headers.includes("title") || !headers.includes("amount")) {
    return { error: "CSV 缺少必要列：消费项目、金额" };
  }

  const rows = table.slice(1).map((cells) => {
    const record: Record<string, unknown> = {};
    headers.forEach((key, index) => {
      record[key] = cells[index]?.trim() ?? "";
    });
    return normalizeRow(record);
  });

  return { rows };
}

/** 解析备份文件内容；文件类型优先看扩展名，其次看首字符 */
export function parseExpenseBackup(
  text: string,
  fileName: string,
): { rows: Record<string, unknown>[] } | { error: string } {
  const content = text.replace(/^\uFEFF/, "").trim();
  if (!content) {
    return { error: "备份文件为空" };
  }

  const isJson =
    fileName.toLowerCase().endsWith(".json") ||
    content.startsWith("{") ||
    content.startsWith("[");

  if (isJson) {
    try {
      const parsed = JSON.parse(content) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : (parsed as { expenses?: unknown })?.expenses;

      if (!Array.isArray(list)) {
        return { error: "JSON 中未找到 expenses 数组" };
      }

      const rows = list
        .filter((item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === "object",
        )
        .map(normalizeRow);

      if (rows.length === 0) {
        return { error: "备份中没有账目数据" };
      }

      return { rows };
    } catch {
      return { error: "JSON 解析失败，请检查文件格式" };
    }
  }

  return parseCsvBackup(text);
}
