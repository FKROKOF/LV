import { PACE_SUGGESTIONS } from "@/config/trip-rules";
import { toDateKey } from "@/lib/format";

export type BudgetValue = "economy" | "comfort" | "luxury";
export type TripStatus =
  | "generating"
  | "pending_selection"
  | "selected"
  | "completed"
  | "failed";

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
  pending_selection: {
    label: "待选择",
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
  failed: {
    label: "生成失败",
    className:
      "bg-[hsl(var(--destructive)/0.12)] text-[hsl(var(--destructive))] border-transparent",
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
 * 行程是否已经「旅行结束」：
 * - 用户手动点了「完成行程」，或
 * - 结束日期已过（结束当天仍算旅途进行中，次日才算结束）
 */
export function isTripFinished(
  status: string,
  endDate: Date | string | null | undefined,
  now: Date | string = new Date(),
) {
  if (status === "completed") return true;
  if (!endDate) return false;
  const endKey = toDateKey(endDate);
  const todayKey = toDateKey(now);
  if (!endKey || !todayKey) return false;
  return endKey < todayKey;
}

/** 「结束日期已过、但用户还没点完成」的行程：显示成「已结束」，和足迹地图保持一致 */
const ENDED_STATUS_META = {
  label: "已结束",
  className: "bg-muted text-muted-foreground border-transparent",
};

export function getTripDisplayStatus(
  status: string,
  endDate?: Date | string | null,
) {
  if (status === "selected" && isTripFinished(status, endDate)) {
    return ENDED_STATUS_META;
  }
  return getTripStatusMeta(status);
}

/**
 * 筛选 / 计数用的有效状态：结束日期已过的计划等同于「已完成」，
 * 避免列表标「已结束」却在「已生成」筛选里、点「已完成」又找不到。
 */
export function effectiveTripStatus(
  status: string,
  endDate?: Date | string | null,
) {
  if (status === "selected" && isTripFinished(status, endDate)) {
    return "completed";
  }
  return status;
}

export const TIME_SLOT_OPTIONS = [
  "清晨",
  "上午",
  "中午",
  "下午",
  "晚上",
  "深夜",
] as const;

export type HotelNeed = "need_recommend" | "already_booked";

export const HOTEL_NEED_OPTIONS: {
  value: HotelNeed;
  label: string;
  hint: string;
}[] = [
  {
    value: "need_recommend",
    label: "需要，帮我推荐酒店",
    hint: "按预算和动线推荐合适的住宿区域",
  },
  {
    value: "already_booked",
    label: "不需要，我已经安排住宿",
    hint: "把已定酒店作为每天的起终点",
  },
];

export type TravelPace = "relaxed" | "moderate" | "packed";

export const TRAVEL_PACE_OPTIONS: {
  value: TravelPace;
  label: string;
  hint: string;
}[] = [
  {
    value: "relaxed",
    label: "轻松慢游",
    hint: `每天约 ${PACE_SUGGESTIONS.relaxed.timeBlocks.min}-${PACE_SUGGESTIONS.relaxed.timeBlocks.max} 个点`,
  },
  {
    value: "moderate",
    label: "舒适适中",
    hint: `每天约 ${PACE_SUGGESTIONS.moderate.timeBlocks.min}-${PACE_SUGGESTIONS.moderate.timeBlocks.max} 个点`,
  },
  {
    value: "packed",
    label: "充实探索",
    hint: `每天约 ${PACE_SUGGESTIONS.packed.timeBlocks.min}-${PACE_SUGGESTIONS.packed.timeBlocks.max} 个点`,
  },
];

export type TransportPreference =
  | "transit"
  | "taxi"
  | "driving"
  | "mixed"
  | "ai_recommend";

export const TRANSPORT_PREFERENCE_OPTIONS: {
  value: TransportPreference;
  label: string;
  hint: string;
}[] = [
  { value: "transit", label: "公交地铁", hint: "步行 + 公共交通" },
  { value: "taxi", label: "打车为主", hint: "节省体力，灵活直达" },
  { value: "driving", label: "自驾", hint: "适合郊区与多点串联" },
  { value: "mixed", label: "灵活组合", hint: "按路段选择最优方式" },
  { value: "ai_recommend", label: "由 AI 推荐", hint: "根据目的地自动判断" },
];

export const TRAVEL_KEYWORD_GROUPS: {
  title: string;
  options: string[];
}[] = [
  {
    title: "城市与生活",
    options: ["城市漫步", "夜市小吃", "咖啡馆", "菜市场", "本地生活"],
  },
  {
    title: "文化与娱乐",
    options: ["博物馆", "历史古迹", "美术馆", "演出展览", "文创街区"],
  },
  {
    title: "自然与户外",
    options: ["山野徒步", "湖海风光", "公园绿地", "日出日落", "骑行"],
  },
  {
    title: "特色体验与放松",
    options: ["温泉", "SPA", "手作工坊", "美食课程", "放空慢游"],
  },
];

export const TRAVEL_KEYWORDS = TRAVEL_KEYWORD_GROUPS.flatMap(
  (group) => group.options,
);

