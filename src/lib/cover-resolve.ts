import { PROVINCE_COVERS, resolveCityCover } from "@/lib/covers";
import { normalizeRegionName, resolveDestinationRegion } from "@/lib/region";

/**
 * 行程目的地封面解析：先按城市字典直配，再退回行政区解析。
 *
 * 目的地经常是 POI 名（「新疆大学(红湖校区)」「杭州东站」），城市字典
 * 匹配不到，但能解析出所属省份；这时用省会/省份代表图兜底，卡片左侧
 * 不会退化成地名首字。所有图片都在 public/covers 下，本地静态资源。
 */
export function resolveDestinationCover(
  destination: string | null | undefined,
): string | null {
  const direct = resolveCityCover(destination);
  if (direct) return direct;

  const region = resolveDestinationRegion(destination ?? "");
  if (!region) return null;

  if (region.city) {
    const byCity = resolveCityCover(region.city);
    if (byCity) return byCity;
  }

  return PROVINCE_COVERS[normalizeRegionName(region.province)] ?? null;
}
