const AMAP_REST_BASE = "https://restapi.amap.com";
const REQUEST_TIMEOUT_MS = 15_000;

export class AmapNotConfiguredError extends Error {
  constructor() {
    super("未配置 AMAP_WEB_SERVICE_KEY，地图定位与路线规划暂不可用");
    this.name = "AmapNotConfiguredError";
  }
}

export class AmapUpstreamError extends Error {
  infocode?: string;

  constructor(message: string, infocode?: string) {
    super(message);
    this.name = "AmapUpstreamError";
    this.infocode = infocode;
  }
}

export type AmapPlace = {
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  poiId: string | null;
};

export type RouteMode = "walking" | "driving" | "transit";

export type RouteLeg = {
  from: string;
  to: string;
  distance: number;
  duration: number;
};

export type RouteResult = {
  distance: number;
  duration: number;
  points: [number, number][];
  legs: RouteLeg[];
};

export function isAmapConfigured() {
  return Boolean(process.env.AMAP_WEB_SERVICE_KEY?.trim());
}

export async function amapGet(
  path: string,
  params: Record<string, string | number | undefined>,
) {
  const key = process.env.AMAP_WEB_SERVICE_KEY?.trim();
  if (!key) throw new AmapNotConfiguredError();

  const url = new URL(`${AMAP_REST_BASE}${path}`);
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      url.searchParams.set(name, String(value));
    }
  }
  url.searchParams.set("key", key);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new AmapUpstreamError(`高德服务返回 HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      status?: string;
      info?: string;
      infocode?: string;
    };

    if (data.status === "1") return data;

    // 10021：QPS 超限，等 600ms 重试一次
    if (data.infocode === "10021" && attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      continue;
    }

    if (data.infocode === "10009") {
      throw new AmapUpstreamError(
        "高德 Web 服务 Key 平台不匹配（10009），请在控制台新建「Web服务」类型 Key 填入 AMAP_WEB_SERVICE_KEY",
        data.infocode,
      );
    }
    if (data.infocode === "20803") {
      throw new AmapUpstreamError(
        "两地距离超出该出行方式的规划范围",
        data.infocode,
      );
    }
    throw new AmapUpstreamError(
      `高德服务返回异常：${data.info ?? "unknown"}（${data.infocode ?? "-"}）`,
      data.infocode,
    );
  }

  throw new AmapUpstreamError("高德服务暂时不可用，请稍后重试");
}

function parseLocation(location?: string): { lng: number; lat: number } | null {
  if (!location) return null;
  const [lng, lat] = location.split(",").map(Number);
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  return { lng, lat };
}

function normalizeCityName(city: string): string {
  return city.replace(/(市|省|自治区|特别行政区|地区|盟|自治州)$/, "").trim();
}

function matchesCity(value: string | null | undefined, city?: string): boolean {
  if (!city) return true;
  const core = normalizeCityName(city);
  if (!core || !value) return false;
  return value.includes(core);
}

/**
 * 先走地理编码（maps_geo），失败再走关键词搜索（maps_text_search）。
 * 两者对应高德 MCP 的同名能力。
 *
 * 注意：地理编码只认标准地址，餐厅 / 酒店这类 POI 名（如「知味观（湖滨总店）」）
 * 会被引擎判为异常并返回 30001 ENGINE_RESPONSE_DATA_ERROR，
 * 因此 geo 报错时不能直接抛出，必须降级到 POI 搜索。
 * 另外 geo 对同名地点（如「解放碑」）可能返回省外结果，命中城市不一致时同样降级到限城 POI 搜索。
 */
export async function geocodePlace(
  name: string,
  city?: string,
): Promise<AmapPlace> {
  let firstGeo: { formatted_address?: string; location?: string } | undefined;
  try {
    const geo = (await amapGet("/v3/geocode/geo", {
      address: name,
      city: city || undefined,
    })) as {
      geocodes?: {
        formatted_address?: string;
        location?: string;
      }[];
    };
    firstGeo = geo.geocodes?.[0];
  } catch (error) {
    if (error instanceof AmapNotConfiguredError) throw error;
    if (!(error instanceof AmapUpstreamError)) throw error;
    // 30001 等引擎异常：继续尝试 POI 搜索
  }

  const geoPoint = parseLocation(firstGeo?.location);
  if (firstGeo && geoPoint && matchesCity(firstGeo.formatted_address, city)) {
    return {
      name,
      address: firstGeo?.formatted_address ?? null,
      lat: geoPoint.lat,
      lng: geoPoint.lng,
      poiId: null,
    };
  }

  const search = (await amapGet("/v5/place/text", {
    keywords: name,
    region: city || undefined,
    city_limit: city ? "true" : "false",
    page_size: 5,
  })) as {
    pois?: {
      id?: string;
      name?: string;
      address?: string;
      pname?: string;
      cityname?: string;
      adname?: string;
      location?: string;
    }[];
  };

  const candidates = (search.pois ?? []).filter((item) => parseLocation(item.location));
  const poi =
    candidates.find((item) =>
      matchesCity(
        [item.pname, item.cityname, item.adname, item.address].filter(Boolean).join(""),
        city,
      ),
    ) ?? candidates[0];
  const poiPoint = parseLocation(poi?.location);
  if (!poi || !poiPoint) {
    // 限城 POI 也找不到时，退回 geo 的原结果，避免整个行程无法定位
    if (firstGeo && geoPoint) {
      return {
        name,
        address: firstGeo?.formatted_address ?? null,
        lat: geoPoint.lat,
        lng: geoPoint.lng,
        poiId: null,
      };
    }
    throw new AmapUpstreamError(`未能在高德地图中找到「${name}」`);
  }

  const address = [poi.pname, poi.cityname, poi.adname, poi.address]
    .filter(Boolean)
    .join("");

  return {
    name: poi.name ?? name,
    address: address || null,
    lat: poiPoint.lat,
    lng: poiPoint.lng,
    poiId: poi.id ?? null,
  };
}

export type RegionInfo = {
  country: string;
  province: string | null;
  city: string | null;
};

/**
 * 逆地理编码：坐标 → 省 / 市 / 国家，用于足迹打卡的归属统计。
 */
export async function reverseGeocode(
  lng: number,
  lat: number,
): Promise<RegionInfo> {
  const data = (await amapGet("/v3/geocode/regeo", {
    location: `${lng},${lat}`,
  })) as {
    regeocode?: {
      addressComponent?: {
        country?: string;
        province?: string | string[];
        city?: string | string[];
      };
    };
  };

  const text = (value?: string | string[]) =>
    typeof value === "string" && value !== "[]" ? value : "";
  const component = data.regeocode?.addressComponent;

  return {
    country: text(component?.country) || "中国",
    province: text(component?.province) || null,
    // 直辖市的 city 字段可能为空数组，此时用省份兜底
    city: text(component?.city) || text(component?.province) || null,
  };
}

function appendPolyline(points: [number, number][], polyline?: string) {  if (!polyline) return;
  for (const pair of polyline.split(";")) {
    const [lng, lat] = pair.split(",").map(Number);
    if (Number.isFinite(lng) && Number.isFinite(lat)) points.push([lng, lat]);
  }
}

export type PlaceSuggestion = {
  id: string;
  name: string;
  address: string;
  city: string | null;
};

/**
 * 目的地输入框的下拉联想，走高德关键词搜索（maps_text_search）。
 */
export async function suggestPlaces(
  keyword: string,
  limit = 6,
  city?: string,
): Promise<PlaceSuggestion[]> {
  const data = (await amapGet("/v5/place/text", {
    keywords: keyword,
    region: city || undefined,
    city_limit: city ? "true" : "false",
    page_size: Math.min(Math.max(limit, 1), 10),
  })) as {
    pois?: {
      id?: string;
      name?: string;
      address?: string | string[];
      pname?: string | string[];
      cityname?: string | string[];
      adname?: string | string[];
    }[];
  };

  return (data.pois ?? [])
    .map((poi, index) => {
      const text = (value?: string | string[]) =>
        typeof value === "string" && value !== "[]" ? value : "";
      const address = [
        text(poi.pname),
        text(poi.cityname),
        text(poi.adname),
        text(poi.address),
      ].join("");
      return {
        id: poi.id ?? `${keyword}-${index}`,
        name: poi.name?.trim() || keyword,
        address,
        city: text(poi.cityname) || text(poi.pname) || null,
      };
    })
    .filter((item) => item.name);
}

export async function planRoute(
  mode: RouteMode,
  origin: { lng: number; lat: number },
  destination: { lng: number; lat: number },
  city?: string,
): Promise<{ distance: number; duration: number; points: [number, number][] }> {
  const originParam = `${origin.lng},${origin.lat}`;
  const destinationParam = `${destination.lng},${destination.lat}`;
  const points: [number, number][] = [];

  if (mode === "transit") {
    const data = (await amapGet("/v3/direction/transit/integrated", {
      origin: originParam,
      destination: destinationParam,
      city: city ?? "全国",
      cityd: city ?? "全国",
    })) as {
      route?: {
        transits?: {
          distance?: string;
          duration?: string;
          segments?: {
            walking?: { steps?: { polyline?: string }[] };
            bus?: { buslines?: { polyline?: string }[] };
          }[];
        }[];
      };
    };

    const transit = data.route?.transits?.[0];
    transit?.segments?.forEach((segment) => {
      segment.walking?.steps?.forEach((step) =>
        appendPolyline(points, step.polyline),
      );
      segment.bus?.buslines?.forEach((line) =>
        appendPolyline(points, line.polyline),
      );
    });

    return {
      distance: Number(transit?.distance ?? 0),
      duration: Number(transit?.duration ?? 0),
      points,
    };
  }

  const data = (await amapGet(
    mode === "walking" ? "/v3/direction/walking" : "/v3/direction/driving",
    { origin: originParam, destination: destinationParam },
  )) as {
    route?: {
      paths?: { distance?: string; duration?: string; steps?: { polyline?: string }[] }[];
    };
  };

  const path = data.route?.paths?.[0];
  path?.steps?.forEach((step) => appendPolyline(points, step.polyline));

  return {
    distance: Number(path?.distance ?? 0),
    duration: Number(path?.duration ?? 0),
    points,
  };
}
