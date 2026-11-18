import { BUDGET_OPTIONS, type BudgetValue } from "@/lib/constants";

export type GenerateInput = {
  origin?: string;
  destination: string;
  destinations: string[];
  days: number;
  budget: BudgetValue;
  budgetAmount: number;
  startDate?: string;
  endDate?: string;
  adults: number;
  children: number;
  preferences: string[];
  customRequirements?: string;
};

export const SYSTEM_PROMPT = `你是一位资深旅行规划师，行程要现实、节奏合理，避免同一天跨区域折返。
所有可定位的地点（景点、餐厅、交通枢纽）必须给出完整名称，后续会用于地图搜索。
每天必须包含早餐/午餐/晚餐建议和至少一种交通方式说明。
返回严格 JSON，不要 Markdown 代码块，不要额外解释文字。

额外要求：
1. 必须输出 A / B / C 三个差异化方案：A 经典必游（覆盖核心地标，动线顺畅）、B 深度人文（老街、博物馆、手作体验，节奏舒缓）、C 轻松度假（自然风光、亲子友好，强度最低）。三个方案的景点组合与每日主题必须明显不同，不能只改标题。
2. 每个方案的 summary 用 1-2 句话说明差异点，并以「适合：」结尾，说明目标人群，例如「适合：初次到访、想覆盖核心景点的旅行者」。
3. time 使用 24 小时制 HH:mm；placeCategory 只能是 attraction / food / transport / hotel；notes 写实用提示（预约、营业时间、预算、排队情况等）。notes 与 transportHint 各控制在 25 字以内，summary 不超过 40 字，不要输出任何多余文字，避免内容过长被截断。
   住宿：除最后一天返程外，每天必须安排 1 个 placeCategory 为 hotel 的住宿节点（通常在晚餐后），placeName 写具体酒店或住宿区域名称；若用户提出住宿位置要求，必须选择符合该位置的酒店并在 notes 中说明理由。
4. 预算档位为 economy（经济）/ comfort（舒适）/ luxury（高端），住宿、餐饮与交通建议必须与预算匹配。
5. days 数组长度必须等于用户指定的天数，dayIndex 从 1 连续递增；每天安排 4-6 个 time block，必须包含早餐、午餐、晚餐。
6. 输出 JSON 的字段必须严格为：{"variants":[{"variantLabel":"A","summary":"…","days":[{"dayIndex":1,"theme":"…","timeBlocks":[{"time":"08:30","activity":"…","placeName":"…","placeCategory":"attraction","transportHint":"…","notes":"…"}]}]}]}，variants 必须包含 A/B/C 三项，不得改名或省略字段。`;

export function buildSystemPrompt(input: GenerateInput): string {
  const custom = input.customRequirements?.trim();
  if (!custom) return SYSTEM_PROMPT;

  return `${SYSTEM_PROMPT}

用户的特殊要求属于硬性约束，优先级高于「经典 / 深度 / 轻松」等风格偏好。住宿、景点、餐饮与每日节奏都必须体现这些要求；若用户点名的景点、酒店或餐厅真实存在，必须安排进行程。`;
}

export function buildUserPrompt(input: GenerateInput): string {
  const budget = BUDGET_OPTIONS.find((option) => option.value === input.budget);
  const preferences =
    input.preferences.length > 0 ? input.preferences.join("、") : "无特别偏好";
  const custom = input.customRequirements?.trim() ?? "";
  const destinationText = input.destinations.join("、");
  const dateRange =
    input.startDate && input.endDate
      ? `${input.startDate.slice(0, 10)} 至 ${input.endDate.slice(0, 10)}`
      : "未指定";

  return `请为以下需求生成 3 套差异化行程方案：
- 出发地：${input.origin ?? "未指定"}
- 目的地：${destinationText}
- 出行日期：${dateRange}
- 行程天数：${input.days} 天
- 同行人数：成人 ${input.adults} 人，儿童 ${input.children} 人
- 预算档位：${budget?.label ?? input.budget}（${budget?.hint ?? ""}）
- 预算总额：约 ¥${input.budgetAmount}
- 旅行偏好：${preferences}
${custom ? `- 用户特殊要求：${custom}` : ""}

要求：三个方案的天数都为 ${input.days} 天，逐日安排具体到景点/餐厅名称，并给出每天的交通方式说明。
多目的地时请合理安排城市之间的移动与住宿，儿童同行时避免强度过高的路线。${
    custom
      ? `

【强约束】用户提出了以下必须遵守的特殊要求，请务必在生成的行程中重点体现并满足：
【用户要求】：${custom}
请确保住宿、景点安排、餐饮选择等严格考虑到这些要求，如果用户点名的景点或酒店存在，必须安排进方案中。`
      : ""
  }`;
}
