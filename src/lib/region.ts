import { CITY_PROVINCE, findCityKey } from "@/lib/covers";

/**
 * 目的地 → 省级行政区 / 城市。
 *
 * 用途：用户建了「北京 2 日行程」但还没打卡时，地图也应该点亮北京，
 * 否则拾光页会出现「护照里有北京、地图上什么都没有」的自相矛盾。
 */

/** 省级简称 → GeoJSON 标准全称（与支付宝 DataV 的 name 保持一致） */
const PROVINCE_FULL_NAME: Record<string, string> = {
  北京: "北京市",
  天津: "天津市",
  上海: "上海市",
  重庆: "重庆市",
  河北: "河北省",
  山西: "山西省",
  内蒙古: "内蒙古自治区",
  辽宁: "辽宁省",
  吉林: "吉林省",
  黑龙江: "黑龙江省",
  江苏: "江苏省",
  浙江: "浙江省",
  安徽: "安徽省",
  福建: "福建省",
  江西: "江西省",
  山东: "山东省",
  河南: "河南省",
  湖北: "湖北省",
  湖南: "湖南省",
  广东: "广东省",
  广西: "广西壮族自治区",
  海南: "海南省",
  四川: "四川省",
  贵州: "贵州省",
  云南: "云南省",
  西藏: "西藏自治区",
  陕西: "陕西省",
  甘肃: "甘肃省",
  青海: "青海省",
  宁夏: "宁夏回族自治区",
  新疆: "新疆维吾尔自治区",
  台湾: "台湾省",
  香港: "香港特别行政区",
  澳门: "澳门特别行政区",
};

/** 直辖市：省级与市级同名，GeoJSON 里也是「北京市」这种单层结构 */
const MUNICIPALITIES = new Set(["北京", "天津", "上海", "重庆"]);

export function provinceFullName(short: string): string {
  return PROVINCE_FULL_NAME[short] ?? short;
}

/**
 * 去掉行政区划后缀，仅用于地名比对（不用于展示）。
 *
 * 注意顺序：先去掉「自治区 / 省 / 市」等后缀，再去掉「维吾尔 / 回族 / 壮族」
 * 这类民族限定词。反过来写会把「新疆维吾尔自治区」整成空串，
 * 于是新疆、广西、宁夏互相匹配（历史 bug：点新疆点亮别的省）。
 */
export function normalizeRegionName(name: string): string {
  return (name ?? "")
    .trim()
    .replace(/(特别行政区|自治区|自治州|自治县|地区|林区|盟|省|市|县|区)$/, "")
    .replace(/(维吾尔|回族|壮族)$/, "");
}

/** 判断两个地名是否指同一个行政区域（「北京市」==「北京」） */
export function isSameRegion(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const left = normalizeRegionName(a);
  const right = normalizeRegionName(b);
  // 归一化后为空说明原名只有后缀，不能拿来互相匹配
  if (!left || !right) return false;
  if (left === right) return true;

  // 「大理」↔「大理白族自治州」、「伊犁」↔「伊犁哈萨克自治州」
  // 只在同省内比对，前缀匹配不会跨省误配
  const [short, long] = left.length <= right.length ? [left, right] : [right, left];
  return short.length >= 2 && long.startsWith(short);
}

/**
 * 纯行政区后缀（「市」「自治区」「白族自治州」）。
 * 命中说明这段字符串本身就是行政区名，不该被当作 POI 处理。
 */
const ADMIN_TAIL =
  /^(?:省|市|自治区|特别行政区|[^省市区]{0,8}自治[区州县]|地区|盟|林区|县|区|旗)$/;

/**
 * 常见 POI 结尾。命中说明用户选的是具体地点（「杭州东站」「北京市人民政府」），
 * 不是行政区，需要收敛到城市。
 */
const POI_TAILS = [
  "站",
  "机场",
  "码头",
  "客运站",
  "地铁站",
  "人民政府",
  "政府",
  "旧址",
  "景区",
  "风景区",
  "风景名胜区",
  "公园",
  "广场",
  "大厦",
  "酒店",
  "宾馆",
  "大学",
  "学院",
  "医院",
  "博物馆",
  "纪念馆",
  "美术馆",
  "步行街",
  "商圈",
  "开发区",
  "新区",
  "街道",
  "镇",
  "乡",
  "村",
  "服务区",
  "游客中心",
  "停车场",
  "地铁",
];

/**
 * 把带 POI 后缀的输入收敛成行政区名。
 *
 * 地名联想框里选中的项常常带后缀——「北京市人民政府(旧址)」「杭州市站」
 * 「杭州西湖风景名胜区」。这些值直接存进行程，会让护照、足迹统计把
 * 出发地/目的地显示成一条 POI 地址，也可能解析出错误的省份。
 *
 * 规则（保守优先，识别不了就原样返回）：
 * 1. 能匹配到已知城市 → 取该城市
 * 2. 剩余部分是纯行政区后缀 → 说明本来就是行政区名，保持用户写法
 * 3. 剩余部分命中 POI 结尾 → 收敛成城市名（直辖市用「北京市」全称）
 * 4. 其它情况 → 原样返回，不猜
 */
export function convergeRegionName(raw: string | null | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "";

  // 去掉尾部括号注释：(旧址)、（天府广场）这类对行政区判断没有帮助
  const compact = value
    .replace(/\s+/g, "")
    .replace(/[（(][^（）()]*[）)]$/, "");
  if (!compact) return value;

  const key = findCityKey(compact);
  if (!key || compact === key) return value;

  const rest = compact.slice(key.length);
  if (!rest) return value;
  if (ADMIN_TAIL.test(rest)) return value;

  if (POI_TAILS.some((tail) => rest.endsWith(tail))) {
    // 直辖市按「北京市」全称展示，其余沿用短名，和 resolveDestinationRegion 保持一致
    return MUNICIPALITIES.has(key) ? `${key}市` : key;
  }

  return value;
}

export type DestinationRegion = {
  /** 省级行政区全称，如「北京市」「新疆维吾尔自治区」 */
  province: string;
  /** 城市名（不带行政后缀的短名），如「北京」「乌鲁木齐」 */
  city: string;
};

const SEPARATORS = /[、,，/|｜·・\-—~～]/;

/**
 * 解析行程目的地。
 * 支持「北京」「北京市」「杭州西湖风景名胜区」「北京市人民政府(旧址)」等写法，
 * 也支持一个字符串里写多个目的地（取第一个能识别的）。
 */
export function resolveDestinationRegion(
  destination: string | null | undefined,
): DestinationRegion | null {
  if (!destination) return null;
  const normalized = destination.replace(/\s+/g, "").trim();
  if (!normalized) return null;

  const targets = [normalized, ...normalized.split(SEPARATORS).filter(Boolean)];

  for (const target of targets) {
    const key = findCityKey(target);
    if (!key) continue;

    // 城市本身可能就是一个省名（如「新疆」「云南」）
    const provinceShort = CITY_PROVINCE[key] ?? key;
    if (!PROVINCE_FULL_NAME[provinceShort]) continue;

    return {
      province: provinceFullName(provinceShort),
      city: MUNICIPALITIES.has(key) ? `${key}市` : key,
    };
  }

  /**
   * 兜底 1：目的地本身就是一个省（「西藏自治区」5 日行程、「海南省环岛」）。
   * 城市字典里只有城市名，找不到对应城市，但省份仍然应该点亮；
   * city 返回空串，由调用方跳过市级统计。
   */
  const provinceShort = normalizeRegionName(normalized);
  if (provinceShort && PROVINCE_FULL_NAME[provinceShort]) {
    return { province: PROVINCE_FULL_NAME[provinceShort], city: "" };
  }

  /**
   * 兜底 2：目的地是 POI，但以省名开头，例如
   * 「西藏大厦」→ 西藏自治区、「海南省三亚市人民检察院」→ 海南省 / 三亚。
   * 从长到短匹配省名，命中后把剩余部分再试一次城市，能认出城市就带上。
   */
  const provinceEntries = Object.entries(PROVINCE_FULL_NAME).sort(
    (a, b) => b[1].length - a[1].length,
  );
  for (const [short, full] of provinceEntries) {
    const byFull = normalized.startsWith(full);
    const byShort = short.length >= 2 && normalized.startsWith(short);
    if (!byFull && !byShort) continue;

    const rest = normalized.slice((byFull ? full : short).length);
    const cityHit = rest ? findCityKey(rest) : null;
    return {
      province: full,
      city: cityHit
        ? MUNICIPALITIES.has(cityHit)
          ? `${cityHit}市`
          : cityHit
        : "",
    };
  }

  return null;
}

/** 目的地 + 解析出的省市；name 保留用户原写法（可能是门店名） */
export type TripDestinationRegion = DestinationRegion & { name: string };

/** 行程存的是 JSON 数组字符串，解析失败一律当空 */
export function parseDestinationNames(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * 解析数据库里存的 destRegions。
 *
 * 这个字段是创建行程时按下拉联想结果写进去的，属于客户端输入，
 * 读出来必须逐项校验形状，缺省或脏数据都跳过，不能让整条行程解析失败。
 */
export function parseDestinationRegions(
  raw: string | null | undefined,
): TripDestinationRegion[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item): TripDestinationRegion[] => {
      if (!item || typeof item !== "object") return [];
      const record = item as Record<string, unknown>;
      const name = typeof record.name === "string" ? record.name.trim() : "";
      const province =
        typeof record.province === "string" ? record.province.trim() : "";
      const city = typeof record.city === "string" ? record.city.trim() : "";
      if (!province) return [];
      return [{ name, province, city }];
    });
  } catch {
    return [];
  }
}

/**
 * 一条行程最终要在地图上点亮的省市。
 *
 * 优先用创建时存下的 destRegions；老数据没有这个字段，退回按目的地名字猜。
 * 名字本身能解析（「杭州」「西藏自治区」）就走原有的猜法，只有门店 / 景区
 * 这类 POI 名字才真的需要 destRegions——「LO新世界百货店(东马路店)」
 * 这种字符串无论怎么猜都猜不出天津。
 *
 * 同名目的地的省市去重，避免一条行程点亮同一个省两次。
 */
export function resolveTripDestinations(trip: {
  destination: string;
  destinations?: string | null;
  destRegions?: string | null;
}): TripDestinationRegion[] {
  const names = Array.from(
    new Set(
      [trip.destination?.trim() ?? "", ...parseDestinationNames(trip.destinations)]
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  );

  const storedByName = new Map(
    parseDestinationRegions(trip.destRegions).map((item) => [item.name, item]),
  );

  const result: TripDestinationRegion[] = [];
  const seen = new Set<string>();

  for (const name of names) {
    const stored = storedByName.get(name);
    const resolved = stored ?? resolveDestinationRegion(name);
    if (!resolved) continue;

    const key = `${resolved.province}|${resolved.city}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ name, province: resolved.province, city: resolved.city });
  }

  return result;
}

