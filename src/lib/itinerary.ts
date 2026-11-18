import type { DayPlan } from "@/lib/ai/schema";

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
