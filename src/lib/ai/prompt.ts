import {
  DEFAULT_TIME_BLOCK_SUGGESTION,
  MAX_TIME_BLOCKS_PER_DAY,
  PACE_SUGGESTIONS,
  PLACE_CATEGORIES,
} from "@/config/trip-rules";
import {
  BUDGET_OPTIONS,
  TRANSPORT_PREFERENCE_OPTIONS,
  TRAVEL_PACE_OPTIONS,
  type BudgetValue,
  type HotelNeed,
  type TransportPreference,
  type TravelPace,
} from "@/lib/constants";
import { type VariantLabel } from "@/lib/ai/schema";

export type GenerateInput = {
  origin?: string;
  destination: string;
  destinations: string[];
  /** 目的地所属省市（与 destinations 对齐，解析不出省份的项不进这个数组） */
  destRegions?: { name: string; province: string; city: string }[];
  days: number;
  budget: BudgetValue;
  budgetAmount: number;
  startDate?: string;
  endDate?: string;
  adults: number;
  children: number;
  preferences: string[];
  customRequirements?: string;
  durationDays?: number;
  durationNights?: number;
  arrivalTimeSlot?: string;
  departureTimeSlot?: string;
  arrivalExactTime?: string;
  departureExactTime?: string;
  hotelNeed?: HotelNeed;
  hotelDetails?: string;
  hotelAddress?: string;
  hotelLat?: number;
  hotelLng?: number;
  travelKeywords?: string[];
  travelPace?: TravelPace;
  transportPreference?: TransportPreference;
};

const ROLE_PROMPT = `你是一位资深旅行规划师，行程要现实、节奏合理，避免同一天跨区域折返。
所有可定位的地点（景点、餐厅、交通枢纽）必须给出完整名称，后续会用于地图搜索。
每天必须包含早餐/午餐/晚餐建议和至少一种交通方式说明。
返回严格 JSON，不要 Markdown 代码块，不要额外解释文字。`;

const SUMMARY_RULE = `每个方案的 summary 用 1-2 句话说明差异点，并以「适合：」结尾，说明目标人群，例如「适合：初次到访、想覆盖核心景点的旅行者」。`;

const DETAIL_RULE = `time 使用 24 小时制 HH:mm；placeCategory 只能是 ${PLACE_CATEGORIES.join(" / ")}；notes 写实用提示（预约、营业时间、预算、排队情况等）。notes 与 transportHint 各控制在 25 字以内，summary 不超过 40 字，不要输出任何多余文字，避免内容过长被截断。
   住宿：除最后一天返程外，每天必须安排 1 个 placeCategory 为 hotel 的住宿节点（通常在晚餐后），placeName 写具体酒店或住宿区域名称；若用户提出住宿位置要求，必须选择符合该位置的酒店并在 notes 中说明理由。`;

const BUDGET_RULE = `预算档位为 economy（经济）/ comfort（舒适）/ luxury（高端），住宿、餐饮与交通建议必须与预算匹配。`;

const DAYS_RULE = `days 数组长度必须等于用户指定的天数，dayIndex 从 1 连续递增；每天安排 ${DEFAULT_TIME_BLOCK_SUGGESTION.min}-${DEFAULT_TIME_BLOCK_SUGGESTION.max} 个 time block，必须包含早餐、午餐、晚餐；任何节奏下均不得超过 ${MAX_TIME_BLOCKS_PER_DAY} 个。`;

const CUSTOM_RULE = `

用户的特殊要求属于硬性约束，优先级高于「经典 / 深度 / 轻松」等风格偏好。住宿、景点、餐饮与每日节奏都必须体现这些要求；若用户点名的景点、酒店或餐厅真实存在，必须安排进行程。`;

/** 三套方案的差异化定位，generate.ts 按此并发各生成一套 */
export const VARIANT_STYLES: VariantStyle[] = [
  {
    label: "A",
    name: "经典必游",
    brief: "覆盖核心地标，动线顺畅",
  },
  {
    label: "B",
    name: "深度人文",
    brief: "老街、博物馆、手作体验，节奏舒缓",
  },
  {
    label: "C",
    name: "轻松度假",
    brief: "自然风光、亲子友好，强度最低",
  },
];

export type VariantStyle = {
  label: VariantLabel;
  name: string;
  brief: string;
};

export const SYSTEM_PROMPT = `${ROLE_PROMPT}

额外要求：
1. 必须输出 A / B / C 三个差异化方案：A 经典必游（覆盖核心地标，动线顺畅）、B 深度人文（老街、博物馆、手作体验，节奏舒缓）、C 轻松度假（自然风光、亲子友好，强度最低）。三个方案的景点组合与每日主题必须明显不同，不能只改标题。
2. ${SUMMARY_RULE}
3. ${DETAIL_RULE}
4. ${BUDGET_RULE}
5. ${DAYS_RULE}
6. 输出 JSON 的字段必须严格为：{"variants":[{"variantLabel":"A","summary":"…","days":[{"dayIndex":1,"theme":"…","timeBlocks":[{"time":"08:30","activity":"…","placeName":"…","placeCategory":"attraction","transportHint":"…","notes":"…"}]}]}]}，variants 必须包含 A/B/C 三项，不得改名或省略字段。`;

export function buildSystemPrompt(input: GenerateInput): string {
  const custom = input.customRequirements?.trim();
  if (!custom) return SYSTEM_PROMPT;

  return `${SYSTEM_PROMPT}${CUSTOM_RULE}`;
}

export type DayRange = { start: number; end: number };

/** 分段生成时追加的硬约束，避免模型仍按整段天数输出 */
function buildRangeRule(range: DayRange, totalDays: number): string {
  const length = range.end - range.start + 1;
  return `

【分段生成（硬约束）】整段行程共 ${totalDays} 天，本次只生成第 ${range.start} 天到第 ${range.end} 天（共 ${length} 天）。
days 数组长度必须正好是 ${length} 天，dayIndex 从 ${range.start} 开始连续递增到 ${range.end}；
不要输出该范围之外的天数，也不要重复生成过的天数。`;
}

/**
 * 单方案版系统提示：只要求生成 VARIANT_STYLES 中指定的一套。
 * 用于把「一次吐三套」拆成「三个并发请求各吐一套」，降低单次输出的时长与体积。
 * range 存在且不是完整区间时，只生成指定天数（用于 8 天以上的长行程分段）。
 */
export function buildVariantSystemPrompt(
  input: GenerateInput,
  style: VariantStyle,
  range?: DayRange,
): string {
  const chunkedRange =
    range !== undefined && (range.start > 1 || range.end < input.days)
      ? range
      : null;

  const prompt = `${ROLE_PROMPT}

额外要求：
1. 只输出【方案 ${style.label}：${style.name}】这一套行程：${style.brief}。variantLabel 必须为 "${style.label}"，不要输出其它方案的任何内容。
2. ${SUMMARY_RULE}
3. ${DETAIL_RULE}
4. ${BUDGET_RULE}
5. ${DAYS_RULE}
6. 输出 JSON 的字段必须严格为：{"variantLabel":"${style.label}","summary":"…","days":[{"dayIndex":1,"theme":"…","timeBlocks":[{"time":"08:30","activity":"…","placeName":"…","placeCategory":"attraction","transportHint":"…","notes":"…"}]}]}，只输出这一个对象，不要包一层 variants 数组。${
    chunkedRange ? buildRangeRule(chunkedRange, input.days) : ""
  }`;

  return input.customRequirements?.trim()
    ? `${prompt}${CUSTOM_RULE}`
    : prompt;
}

export function buildUserPrompt(
  input: GenerateInput,
  style?: VariantStyle,
  range?: DayRange,
): string {
  const scope = style ? "本方案" : "三个方案";
  const chunked =
    range !== undefined && (range.start > 1 || range.end < input.days);
  const chunkLength = range ? range.end - range.start + 1 : input.days;
  const includeArrival = !chunked || range?.start === 1;
  const includeDeparture = !chunked || range?.end === input.days;
  const budget = BUDGET_OPTIONS.find((option) => option.value === input.budget);
  const preferences =
    input.preferences.length > 0 ? input.preferences.join("、") : "无特别偏好";
  const custom = input.customRequirements?.trim() ?? "";
  const destinationText = input.destinations.join("、");
  const dateRange =
    input.startDate && input.endDate
      ? `${input.startDate.slice(0, 10)} 至 ${input.endDate.slice(0, 10)}`
      : "未指定";

  const paceValue = input.travelPace ?? "moderate";
  const transportValue = input.transportPreference ?? "ai_recommend";
  const pace =
    TRAVEL_PACE_OPTIONS.find((option) => option.value === paceValue) ??
    TRAVEL_PACE_OPTIONS[1];
  const transport =
    TRANSPORT_PREFERENCE_OPTIONS.find(
      (option) => option.value === transportValue,
    ) ?? TRANSPORT_PREFERENCE_OPTIONS[4];
  const keywords = input.travelKeywords ?? [];

  const PACE_GUIDE: Record<TravelPace, string> = {
    relaxed: `每天安排约 ${PACE_SUGGESTIONS.relaxed.timeBlocks.min}-${PACE_SUGGESTIONS.relaxed.timeBlocks.max} 个节点（含三餐），其中核心景点 ${PACE_SUGGESTIONS.relaxed.coreSpots.min}-${PACE_SUGGESTIONS.relaxed.coreSpots.max} 个，留出充足休息与自由活动时间，避免早出晚归`,
    moderate: `每天安排约 ${PACE_SUGGESTIONS.moderate.timeBlocks.min}-${PACE_SUGGESTIONS.moderate.timeBlocks.max} 个节点（含三餐），其中核心景点 ${PACE_SUGGESTIONS.moderate.coreSpots.min}-${PACE_SUGGESTIONS.moderate.coreSpots.max} 个，节奏均衡，兼顾体验与休息`,
    packed: `每天安排约 ${PACE_SUGGESTIONS.packed.timeBlocks.min}-${PACE_SUGGESTIONS.packed.timeBlocks.max} 个节点（含三餐），其中核心景点 ${PACE_SUGGESTIONS.packed.coreSpots.min}-${PACE_SUGGESTIONS.packed.coreSpots.max} 个，尽可能充实，但避免同一天跨区域折返`,
  };

  const TRANSPORT_GUIDE: Record<TransportPreference, string> = {
    transit:
      "优先步行、地铁与公交，transportHint 必须写清具体线路或站点",
    taxi: "以打车为主，transportHint 说明大致车程与费用",
    driving: "以自驾为主，transportHint 提示停车位置与路况",
    mixed: "根据距离灵活组合步行、公交与打车，选择最省时的方式",
    ai_recommend: "根据目的地实际情况与路段距离推荐最合适的交通方式",
  };

  const arrivalText = input.arrivalTimeSlot
    ? `${input.arrivalTimeSlot}${input.arrivalExactTime ? `（具体 ${input.arrivalExactTime}）` : ""}`
    : "";
  const departureText = input.departureTimeSlot
    ? `${input.departureTimeSlot}${input.departureExactTime ? `（具体 ${input.departureExactTime}）` : ""}`
    : "";

  const hotelCoordinate =
    input.hotelLat !== undefined && input.hotelLng !== undefined
      ? `经纬度 ${input.hotelLng}, ${input.hotelLat}`
      : "";

  const stayConstraint =
    input.hotelNeed === "already_booked"
      ? input.hotelDetails
        ? `用户已自行安排住宿：${input.hotelDetails}${
            input.hotelAddress ? `（${input.hotelAddress}）` : ""
          }${hotelCoordinate ? `，${hotelCoordinate}` : ""}。请把该酒店作为每天行程的起点和终点，住宿节点必须使用该名称`
        : "用户已自行安排住宿（未提供具体名称）。请不要再推荐新酒店，住宿节点统一标注「用户已订住宿」"
      : "用户需要推荐酒店。请按预算与动线在方案中推荐具体的住宿区域或酒店（placeCategory=hotel），并在 notes 中说明选择理由";

  const keywordConstraint =
    keywords.length > 0
      ? `重点安排与「${keywords.join("、")}」相关的体验，${scope}都要体现，每天至少覆盖一个关键词`
      : "用户未指定旅行关键词，按目的地特色安排即可";

  return `${
    style
      ? `请为以下需求生成【方案 ${style.label}：${style.name}】这一套行程方案：`
      : "请为以下需求生成 3 套差异化行程方案："
  }
- 出发地：${input.origin ?? "未指定"}
- 目的地：${destinationText}
- 出行日期：${dateRange}
- 行程天数：${input.days} 天${
    chunked && range
      ? `（本次只输出第 ${range.start}–${range.end} 天，共 ${chunkLength} 天）`
      : ""
  }
- 同行人数：成人 ${input.adults} 人，儿童 ${input.children} 人
- 预算档位：${budget?.label ?? input.budget}（${budget?.hint ?? ""}）
- 预算总额：约 ¥${input.budgetAmount}
- 旅行偏好：${preferences}
- 旅行节奏：${pace.label}（${pace.hint}）
- 交通偏好：${transport.label}（${transport.hint}）
- 抵达时间：${arrivalText || "未指定"}
- 返程时间：${departureText || "未指定"}
${custom ? `- 用户特殊要求：${custom}` : ""}

要求：${
    chunked && range
      ? `${scope}本次只需输出第 ${range.start}–${range.end} 天共 ${chunkLength} 天（整段行程共 ${input.days} 天），逐日安排具体到景点/餐厅名称，并给出每天的交通方式说明`
      : `${scope}的天数都为 ${input.days} 天，逐日安排具体到景点/餐厅名称，并给出每天的交通方式说明`
  }。
多目的地时请合理安排城市之间的移动与住宿，儿童同行时避免强度过高的路线。

【本单偏好硬约束，${scope}都必须遵守】
1. 旅行节奏：${PACE_GUIDE[paceValue]}。每天的 timeBlocks 仍须包含早餐、午餐、晚餐。
2. 交通偏好：${TRANSPORT_GUIDE[transportValue]}。
3. 住宿安排：${stayConstraint}。
4. 旅行关键词：${keywordConstraint}。
${
  arrivalText && includeArrival
    ? `5. 抵达衔接：用户将于 ${arrivalText} 抵达目的地，第一天的第一项活动必须晚于抵达时间，抵达前不得安排景点或正餐；若抵达较晚，当天只安排入住与就近用餐。
`
    : ""
}${
  departureText && includeDeparture
    ? `6. 返程衔接：用户将于 ${departureText} 返程，最后一天的活动必须在此时间之前结束，并预留至少 2 小时前往机场或车站。
`
    : ""
}${
  custom
    ? `

【强约束】用户提出了以下必须遵守的特殊要求，请务必在生成的行程中重点体现并满足：
【用户要求】：${custom}
请确保住宿、景点安排、餐饮选择等严格考虑到这些要求，如果用户点名的景点或酒店存在，必须安排进方案中。`
    : ""
}`;
}
