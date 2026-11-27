/**
 * 相邻路段交通详情的公共类型。
 * 只包含类型与纯函数，可被客户端组件安全引用。
 */

export type LegStepType = "walk" | "bus" | "subway" | "railway" | "drive";

export type LegMode = "walking" | "driving" | "transit";

export type LegStep = {
  type: LegStepType;
  instruction: string;
  lineName: string | null;
  direction: string | null;
  fromStop: string | null;
  toStop: string | null;
  stopCount: number | null;
  distance: number;
  duration: number;
  polyline: string | null;
};

export type LegOption = {
  id: string;
  label: string;
  distance: number;
  duration: number;
  /** 公交 / 地铁票价（元），驾车与步行为 0 */
  cost: number;
  walkingDistance: number;
  /** 乘车段数，用于「少换乘」排序 */
  transferCount: number;
  /** 仅驾车：红绿灯数量 */
  trafficLights?: number;
  /** 仅驾车：过路费（元） */
  tolls?: number;
  /** 仅驾车：打车预估费用（元） */
  taxiCost?: number;
  steps: LegStep[];
};

export type LegDetail = {
  mode: LegMode;
  updatedAt: string;
  options: LegOption[];
};

/** Place.transitDetails 的实际存储结构：按下一地点 + 出行方式缓存 */
export type LegCacheEntry = {
  toPlaceId: string;
  modes: Partial<Record<LegMode, LegDetail>>;
};

export function parseLegCache(raw: string | null | undefined): LegCacheEntry | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LegCacheEntry> | null;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.toPlaceId !== "string") return null;
    if (!parsed.modes || typeof parsed.modes !== "object") return null;
    return { toPlaceId: parsed.toPlaceId, modes: parsed.modes };
  } catch {
    return null;
  }
}
