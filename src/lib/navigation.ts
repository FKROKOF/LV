/**
 * 外部导航 App 唤起工具。
 *
 * 设计原则：
 * 1. 零 Key 依赖 —— 全部使用各家官方公开 URI，不需要高德/百度/腾讯的任何密钥，
 *    因此地图 Key 未配置时「去导航」依旧可用，不会出现死路。
 * 2. 坐标统一使用 GCJ-02（高德坐标系）。本项目坐标均来自高德 Web 服务，
 *    故直接透传并在各 URI 显式声明 coord_type=gcj02，避免二次转换成 BD-09 时出错。
 * 3. 没有坐标时退化为「按名称搜索」，只要用户给了城市就能定位到大致区域。
 */

export type NavProvider = "amap" | "baidu" | "tencent";

export type NavMode = "drive" | "walk" | "transit";

export type NavTarget = {
  name: string;
  lat?: number | null;
  lng?: number | null;
  city?: string | null;
  address?: string | null;
};

export type NavProviderMeta = {
  id: NavProvider;
  label: string;
  short: string;
  /** 按钮用的 Tailwind 类，和 App 里现有配色保持一致 */
  className: string;
};

export const NAV_PROVIDERS: NavProviderMeta[] = [
  {
    id: "amap",
    label: "高德地图",
    short: "高德",
    className:
      "border-sky-200 bg-sky-50 text-sky-700 hover:border-sky-300 hover:bg-sky-100",
  },
  {
    id: "baidu",
    label: "百度地图",
    short: "百度",
    className:
      "border-blue-200 bg-blue-50 text-blue-700 hover:border-blue-300 hover:bg-blue-100",
  },
  {
    id: "tencent",
    label: "腾讯地图",
    short: "腾讯",
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-100",
  },
];

const SRC = "bovue";

/** 坐标有效性校验：高德 / GCJ-02 的合法范围 */
export function isValidCoord(
  lat?: number | null,
  lng?: number | null,
): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function coordPart(lat: number, lng: number) {
  // 6 位小数 ≈ 0.1m，足够且不会因浮点尾数污染 URL
  return `${lng.toFixed(6)},${lat.toFixed(6)}`;
}

function cleanPlaceName(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return "目的地";
  // 有些 POI 名称本身带了括号补充说明，跳转搜索时保留更准确，这里只做长度兜底
  return trimmed.length > 60 ? trimmed.slice(0, 60) : trimmed;
}

/**
 * 生成某家地图的导航 / 搜索链接。
 * 有坐标 → 直接点到点导航；无坐标 → 按名称 + 城市搜索。
 */
export function buildNavUrl(
  provider: NavProvider,
  target: NavTarget,
  mode: NavMode = "drive",
): string {
  const name = cleanPlaceName(target.name);
  const city = target.city?.trim() ?? "";
  const hasCoord = isValidCoord(target.lat, target.lng);
  const coord = hasCoord ? coordPart(target.lat as number, target.lng as number) : "";

  if (provider === "amap") {
    if (hasCoord) {
      const amapMode = mode === "drive" ? "car" : mode === "walk" ? "walk" : "bus";
      // callnative=1：移动端优先唤起高德 App，未安装则落到网页版
      return `https://uri.amap.com/navigation?to=${coord},${encodeURIComponent(
        name,
      )}&mode=${amapMode}&policy=1&src=${SRC}&coordinate=gaode&callnative=1`;
    }
    const cityQuery = city ? `&city=${encodeURIComponent(city)}` : "";
    return `https://uri.amap.com/search?keyword=${encodeURIComponent(
      name,
    )}${cityQuery}&src=${SRC}&callnative=1`;
  }

  if (provider === "baidu") {
    const baiduMode = mode === "drive" ? "driving" : mode === "walk" ? "walking" : "transit";
    if (hasCoord) {
      // coord_type=gcj02 明确告知百度：进来的是高德坐标，别当 bd09ll 用
      return `https://api.map.baidu.com/direction?destination=${encodeURIComponent(
        `latlng:${target.lat},${target.lng}|name:${name}`,
      )}&mode=${baiduMode}&coord_type=gcj02&output=html&src=webapp.${SRC}`;
    }
    const region = city ? `&region=${encodeURIComponent(city)}` : "";
    return `https://api.map.baidu.com/place/search?query=${encodeURIComponent(
      name,
    )}${region}&output=html&src=webapp.${SRC}`;
  }

  // tencent
  if (hasCoord) {
    const qqType = mode === "drive" ? "drive" : mode === "walk" ? "walk" : "bus";
    return `https://apis.map.qq.com/uri/v1/routeplan?type=${qqType}&to=${encodeURIComponent(
      name,
    )}&tocoord=${target.lat},${target.lng}&policy=0&referer=${SRC}`;
  }
  const region = city ? `&region=${encodeURIComponent(city)}` : "";
  return `https://apis.map.qq.com/uri/v1/search?keyword=${encodeURIComponent(
    name,
  )}${region}&referer=${SRC}`;
}

/** 判断链接是否真的能点到点导航（用来给 UI 提示「按名称搜索」） */
export function canNavigatePrecisely(target: NavTarget): boolean {
  return isValidCoord(target.lat, target.lng);
}
