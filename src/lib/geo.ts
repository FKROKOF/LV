/**
 * 行政区划 GeoJSON 装载（服务端）
 *
 * 为什么不用 `/api/geo?code=xxx`：
 * 线上（Netlify + Next Data Cache / CDN）会把带 query 的响应按路径复用，
 * 结果是先请求到的省份被缓存后，所有 code 都返回同一份数据
 * （表现为「点新疆进的是陕西/甘肃的市级地图」）。
 * 因此这里统一走路径参数 `/api/geo/{code}`，缓存键天然唯一；
 * 同时对上游响应做行政区划校验，宁可报错也不返回串省的数据。
 */

const DATAV_BASE = "https://geo.datav.aliyun.com/areas_v3/bound";
/** 进程内缓存，避免每次下钻都穿透到阿里云 */
const TTL = 7 * 24 * 60 * 60 * 1000;
const memory = new Map<string, { at: number; data: unknown }>();

export type GeoJsonFeatureCollection = {
  type?: string;
  features?: {
    properties?: {
      name?: string;
      adcode?: number | string;
      parent?: { adcode?: number | string };
      center?: [number, number] | string | null;
      centroid?: [number, number] | null;
    };
    geometry?: { type: string; coordinates: unknown } | null;
  }[];
};

/** 只接受 6 位行政区划代码，拒绝任意字符串穿透到上游 */
export function normalizeGeoCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const code = raw.trim();
  return /^\d{6}$/.test(code) ? code : null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * 校验上游返回的数据确实属于请求的行政区划。
 * 全国视图看 feature 数量与省名；省级视图看市的 parent.adcode。
 */
export function matchesGeoCode(data: unknown, code: string): boolean {
  if (!isPlainObject(data)) return false;
  const features = data.features;
  if (!Array.isArray(features) || features.length === 0) return false;

  const propsOf = (item: unknown) =>
    isPlainObject(item) && isPlainObject(item.properties) ? item.properties : null;

  if (code === "100000") {
    const names = features
      .map((item) => {
        const props = propsOf(item);
        return typeof props?.name === "string" ? props.name : "";
      })
      .filter(Boolean);
    return names.length >= 30 && names.includes("北京市") && names.includes("新疆维吾尔自治区");
  }

  const expected = Number(code);
  const owned = features.filter((item) => {
    const props = propsOf(item);
    if (!props) return false;
    const parent = isPlainObject(props.parent) ? props.parent : null;
    return Number(parent?.adcode) === expected;
  }).length;

  // 上游偶尔会返回整表（如请求省级却给了全国），这里至少要过半归属本省
  return owned > 0 && owned >= Math.ceil(features.length / 2);
}

export async function loadGeoJson(code: string): Promise<GeoJsonFeatureCollection> {
  const hit = memory.get(code);
  if (hit && Date.now() - hit.at < TTL) {
    return hit.data as GeoJsonFeatureCollection;
  }

  // cache: "no-store" —— 不进入 Next Data Cache，避免跨 code 复用同一份响应
  const res = await fetch(`${DATAV_BASE}/${code}_full.json`, { cache: "no-store" });
  if (!res.ok) throw new Error(`上游地图服务返回 ${res.status}`);

  const data = (await res.json()) as GeoJsonFeatureCollection;
  if (!matchesGeoCode(data, code)) {
    throw new Error(`地图数据与行政区划 ${code} 不匹配`);
  }

  memory.set(code, { at: Date.now(), data });
  return data;
}

/**
 * 统一使用 no-store：
 * 数据本身已经有进程内缓存，禁止 CDN / 浏览器按 URL 复用响应，
 * 避免再次出现「不同 code 拿到同一份地图」的问题。
 */
export function geoResponseHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store, max-age=0",
    "CDN-Cache-Control": "no-store",
    "Netlify-CDN-Cache-Control": "no-store",
  };
}
