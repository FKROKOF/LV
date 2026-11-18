import {
  BUDGET_OPTIONS,
  TRAVEL_PREFERENCES,
  type BudgetValue,
} from "@/lib/constants";
import type { GenerateInput } from "@/lib/ai/prompt";

export type ParseInputResult =
  | { ok: true; value: GenerateInput }
  | { ok: false; error: string };

const MAX_DESTINATIONS = 5;
const BUDGET_RANGE = { min: 1000, max: 50000 };
const DEFAULT_BUDGET_AMOUNT: Record<BudgetValue, number> = {
  economy: 3000,
  comfort: 8000,
  luxury: 20000,
};

function readDate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function parseGenerateInput(body: unknown): ParseInputResult {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "请求体格式不正确" };
  }

  const raw = body as Record<string, unknown>;

  const destination =
    typeof raw.destination === "string" ? raw.destination.trim() : "";
  if (!destination) return { ok: false, error: "请填写目的地" };
  if (destination.length > 30) {
    return { ok: false, error: "目的地名称不能超过 30 个字符" };
  }

  const rawDestinations = Array.isArray(raw.destinations)
    ? raw.destinations.filter((item): item is string => typeof item === "string")
    : [];
  const destinations = Array.from(
    new Set(
      rawDestinations
        .map((item) => item.trim())
        .filter((item) => item.length > 0 && item.length <= 30),
    ),
  ).slice(0, MAX_DESTINATIONS);
  if (destinations.length === 0) destinations.push(destination);

  const origin =
    typeof raw.origin === "string" ? raw.origin.trim().slice(0, 30) : "";

  const days = Number(raw.days);
  if (!Number.isInteger(days) || days < 1 || days > 10) {
    return { ok: false, error: "行程天数需在 1-10 天之间" };
  }

  if (!BUDGET_OPTIONS.some((option) => option.value === raw.budget)) {
    return { ok: false, error: "预算档位不正确" };
  }
  const budget = raw.budget as BudgetValue;

  const rawAmount = Number(raw.budgetAmount);
  const budgetAmount =
    Number.isFinite(rawAmount) &&
    rawAmount >= BUDGET_RANGE.min &&
    rawAmount <= BUDGET_RANGE.max
      ? Math.round(rawAmount)
      : DEFAULT_BUDGET_AMOUNT[budget];

  const startDate = readDate(raw.startDate);
  const endDate = readDate(raw.endDate);
  if (startDate === null || endDate === null) {
    return { ok: false, error: "出行日期格式不正确" };
  }
  if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
    return { ok: false, error: "结束日期不能早于出发日期" };
  }

  const adults = Number(raw.adults ?? 1);
  const children = Number(raw.children ?? 0);
  if (!Number.isInteger(adults) || adults < 1 || adults > 9) {
    return { ok: false, error: "成人数量需在 1-9 之间" };
  }
  if (!Number.isInteger(children) || children < 0 || children > 9) {
    return { ok: false, error: "儿童数量需在 0-9 之间" };
  }

  const rawPreferences = Array.isArray(raw.preferences)
    ? raw.preferences.filter((item): item is string => typeof item === "string")
    : [];
  const preferences = Array.from(
    new Set(
      rawPreferences.filter((item) =>
        (TRAVEL_PREFERENCES as readonly string[]).includes(item),
      ),
    ),
  );

  const customRequirements =
    typeof raw.customRequirements === "string"
      ? raw.customRequirements.trim().slice(0, 200)
      : "";

  return {
    ok: true,
    value: {
      origin: origin || undefined,
      destination,
      destinations,
      days,
      budget,
      budgetAmount,
      startDate,
      endDate,
      adults,
      children,
      preferences,
      customRequirements: customRequirements || undefined,
    },
  };
}
