import type { DayPlan, TimeBlock } from "@/lib/ai/schema";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** 时间线排序键：HH:mm 可直接字符串比较；「未定」等无时刻块排在所有定时块之后 */
export function timeBlockSortKey(time: string) {
  return TIME_PATTERN.test(time) ? time : "99:99";
}

/** 按时间顺序插入时间块；同刻稳定插入到同刻块之后，返回新数组与插入下标 */
export function insertTimeBlock(blocks: TimeBlock[], block: TimeBlock) {
  const key = timeBlockSortKey(block.time);
  const found = blocks.findIndex((item) => timeBlockSortKey(item.time) > key);
  const index = found === -1 ? blocks.length : found;
  const next = [...blocks];
  next.splice(index, 0, block);
  return { blocks: next, index };
}

export function parseItineraryDays(value: string): DayPlan[] {
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? (parsed as DayPlan[]) : [];
  } catch {
    return [];
  }
}

/** 把 summary 里的「适合：xxx」拆出来，用于方案卡片的差异点展示 */
export function splitSummary(summary: string) {
  const keyword = "适合：";
  const index = summary.indexOf(keyword);
  if (index === -1) return { main: summary, suitableFor: null as string | null };

  return {
    main: summary.slice(0, index).trim().replace(/[，。；]$/, ""),
    suitableFor: summary.slice(index + keyword.length).trim(),
  };
}
