export type BudgetValue = "economy" | "comfort" | "luxury";
export type TripStatus = "generating" | "selected" | "completed";

export const BUDGET_OPTIONS: {
  value: BudgetValue;
  label: string;
  hint: string;
}[] = [
  { value: "economy", label: "经济", hint: "¥300–600 / 天" },
  { value: "comfort", label: "舒适", hint: "¥800–1500 / 天" },
  { value: "luxury", label: "高端", hint: "¥2500+ / 天" },
];

export const TRAVEL_PREFERENCES = [
  "自然风光",
  "历史人文",
  "美食探店",
  "亲子游",
  "拍照打卡",
  "休闲度假",
] as const;

export const TRIP_STATUS_META: Record<
  TripStatus,
  { label: string; className: string }
> = {
  generating: {
    label: "生成中",
    className:
      "bg-[hsl(var(--sky)/0.12)] text-[hsl(var(--sky))] border-transparent",
  },
  selected: {
    label: "已生成",
    className:
      "bg-[hsl(var(--mint)/0.13)] text-[hsl(var(--mint))] border-transparent",
  },
  completed: {
    label: "已完成",
    className: "bg-muted text-muted-foreground border-transparent",
  },
};

export function getBudgetLabel(value: string) {
  return BUDGET_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

export function getTripStatusMeta(status: string) {
  return (
    TRIP_STATUS_META[status as TripStatus] ?? {
      label: status,
      className: "bg-secondary text-secondary-foreground border-border",
    }
  );
}

/**
 * 表格中展示的状态：结合方案数量区分「生成中」与「已生成」，
 * 列表页的筛选仍沿用 TRIP_STATUS_META。
 */
export function getTripDisplayStatus(status: string, itineraryCount: number) {
  if (status === "completed") {
    return {
      label: "已完成",
      className: "bg-muted text-muted-foreground border-transparent",
    };
  }
  if (status === "selected" || itineraryCount > 0) {
    return {
      label: "已生成",
      className:
        "bg-[hsl(var(--mint)/0.13)] text-[hsl(var(--mint))] border-transparent",
    };
  }
  return {
    label: "生成中",
    className:
      "bg-[hsl(var(--sky)/0.12)] text-[hsl(var(--sky))] border-transparent",
  };
}
