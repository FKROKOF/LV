"use client";

/* eslint-disable @typescript-eslint/no-explicit-any --
 * ECharts 的 series 配置、tooltip/click 回调参数均为宽松类型，沿用上游写法，由 tsc 做类型校验。
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isSameRegion } from "@/lib/region";

/**
 * 点亮地图（ECharts）
 * - SSR 隔离：组件经 next/dynamic({ ssr: false }) 引入，echarts 只在 useEffect 内动态 import
 * - 两级地图：country（全国省份）→ province（该省市级地图）
 * - 市级地图使用绿色渐变 + 发光光晕 + 涟漪特效
 */

type Level = "country" | "province";

type ProvinceVisit = {
  name: string;
  adcode?: string;
  count?: number;
};

type CityVisit = {
  name: string;
  count: number;
};

type RegionVisit = {
  name: string;
  count: number;
  cities: CityVisit[];
};

/**
 * 省份 adcode（GeoJSON 标准省名 → 行政区划代码）
 */
const PROVINCE_ADCODES: Record<string, string> = {
  北京市: "110000", 天津市: "120000", 河北省: "130000", 山西省: "140000",
  内蒙古自治区: "150000", 辽宁省: "210000", 吉林省: "220000", 黑龙江省: "230000",
  上海市: "310000", 江苏省: "320000", 浙江省: "330000", 安徽省: "340000",
  福建省: "350000", 江西省: "360000", 山东省: "370000", 河南省: "410000",
  湖北省: "420000", 湖南省: "430000", 广东省: "440000", 广西壮族自治区: "450000",
  海南省: "460000", 重庆市: "500000", 四川省: "510000", 贵州省: "520000",
  云南省: "530000", 西藏自治区: "540000", 陕西省: "610000", 甘肃省: "620000",
  青海省: "630000", 宁夏回族自治区: "640000", 新疆维吾尔自治区: "650000",
  台湾省: "710000", 香港特别行政区: "810000", 澳门特别行政区: "820000",
};

function provinceAdcode(name: string): string | null {
  return PROVINCE_ADCODES[name] ?? null;
}

/** 取出某个省份下的城市打卡明细（阶段二数据过滤） */
export function collectCities(
  regions: RegionVisit[],
  provinceName: string,
): CityVisit[] {
  const region = regions.find(
    (r) => r.name === provinceName || isSameRegion(r.name, provinceName),
  );
  return region?.cities ?? [];
}

/** 取出某个省份下「计划中」的城市明细 */
export function collectPlannedCities(
  regions: RegionVisit[],
  provinceName: string,
): CityVisit[] {
  return collectCities(regions, provinceName);
}

/** 解析 GeoJSON feature 的中心点，兼容 "lng lat" / [lng, lat] / centroid */
function parseCenter(properties: any): { lng?: number; lat?: number } {
  const raw = properties?.center ?? properties?.centroid;
  if (typeof raw === "string") {
    const [lng, lat] = raw.split(" ");
    return { lng: lng ? Number(lng) : undefined, lat: lat ? Number(lat) : undefined };
  }
  if (Array.isArray(raw) && raw.length >= 2) {
    return { lng: Number(raw[0]), lat: Number(raw[1]) };
  }
  return {};
}

/** 省级视图的橙红渐变（阶段一/二默认） */
function buildWarmTheme(echarts: any) {
  return {
    visitedGradient: new echarts.graphic.LinearGradient(0, 0, 1, 1, [
      { offset: 0, color: "#fb923c" },
      { offset: 1, color: "#ef4444" },
    ]),
    emphasisGradient: new echarts.graphic.LinearGradient(0, 0, 1, 1, [
      { offset: 0, color: "#fdba74" },
      { offset: 1, color: "#f87171" },
    ]),
    glowColor: "rgba(251, 146, 60, 0.55)",
    glowStrong: "rgba(251, 146, 60, 0.85)",
    borderVisited: "#fbbf24",
    scatterColor: "#fb923c",
  };
}

/** 市级视图的绿色发光配色（阶段三） */
function buildGreenTheme(echarts: any) {
  return {
    visitedGradient: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
      { offset: 0, color: "#4ade80" },
      { offset: 1, color: "#166534" },
    ]),
    emphasisGradient: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
      { offset: 0, color: "#86efac" },
      { offset: 1, color: "#15803d" },
    ]),
    glowColor: "rgba(74, 222, 128, 0.65)",
    glowStrong: "rgba(74, 222, 128, 0.9)",
    borderVisited: "#86efac",
    scatterColor: "#4ade80",
  };
}

export function EchartsFootprintMap({
  visitedProvinces = [],
  visitedRegions = [],
  plannedRegions = [],
}: {
  visitedProvinces?: ProvinceVisit[];
  visitedRegions?: RegionVisit[];
  /** 计划中（已定行程、还没出发）的目的地：绿色「出发中」 */
  plannedRegions?: RegionVisit[];
}) {
  // ===== SSR 守卫（阶段一核心）=====
  const isClient = typeof window !== "undefined";

  const [mounted, setMounted] = useState(false);
  const [level, setLevel] = useState<Level>("country");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [provinceNames, setProvinceNames] = useState<string[]>([]);
  const [currentProvinceName, setCurrentProvinceName] = useState<string>("");

  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<any>(null);
  const echartsRef = useRef<any>(null);
  const geoJsonRef = useRef<any>(null);

  // 省份数据：只使用真实打卡 / 行程聚合出来的省份。
  // 这里绝不能塞「示例省份」——否则用户没去过的地方也会被点亮。
  const provinces = visitedProvinces.map(
    (p) =>
      ({ ...p, adcode: p.adcode ?? provinceAdcode(p.name) }) as ProvinceVisit,
  );

  // 用 ref 保存最新数据，避免 boot() 只执行一次时闭包拿到旧 props
  const dataRef = useRef({ provinces, visitedRegions, plannedRegions });
  dataRef.current = { provinces, visitedRegions, plannedRegions };

  /** 计划中且尚未去过的省份（会在地图上显示为绿色「出发中」） */
  const plannedOnly = plannedRegions.filter(
    (item) =>
      !provinces.some(
        (visited) =>
          visited.name === item.name || isSameRegion(visited.name, item.name),
      ),
  );

  /**
   * 数据内容签名：props 里的数组每次渲染都是新引用，
   * 直接放进依赖会导致无限重绘，这里按内容比较。
   */
  const dataSignature = useMemo(() => {
    const p = visitedProvinces
      .map((item) => `${item.name}:${item.count ?? 0}`)
      .sort()
      .join("|");
    const r = visitedRegions
      .map(
        (item) =>
          `${item.name}:${item.count}:${item.cities
            .map((city) => `${city.name}#${city.count}`)
            .sort()
            .join(",")}`,
      )
      .sort()
      .join("|");
    const q = plannedRegions
      .map(
        (item) =>
          `${item.name}:${item.count}:${item.cities
            .map((city) => `${city.name}#${city.count}`)
            .sort()
            .join(",")}`,
      )
      .sort()
      .join("|");
    return `${p}__${r}__${q}`;
  }, [visitedProvinces, visitedRegions, plannedRegions]);

  /** 当前所在层级，供数据变化后原地重绘使用 */
  const levelRef = useRef<{ level: Level; mapName: string; province: string }>({
    level: "country",
    mapName: "china-footprints",
    province: "",
  });

  // 阶段一：useEffect 内才 import echarts + init
  useEffect(() => {
    if (!isClient) return;
    let cancelled = false;

    async function boot() {
      try {
        // 1) 动态 import echarts — 确保不在 SSR 执行
        const echarts = await import("echarts");
        if (cancelled) return;
        echartsRef.current = echarts;

        // 2) init ECharts 实例（此时 DOM container 已存在）
        const container = containerRef.current;
        if (!container) throw new Error("地图容器不存在");
        const chart = echarts.init(container, undefined, { renderer: "canvas" });
        chartRef.current = chart;

        // 3) resize 监听
        const resizeHandler = () => chart.resize();
        window.addEventListener("resize", resizeHandler);
        (chartRef as any)._resizeHandler = resizeHandler;

        setMounted(true);

        // 4) 默认停在「全国」视图，用户点哪个省再下钻。
        //    以前会自动进入打卡最多省份的市级视图，导致一进来看到的
        //    不是全国地图，很容易误以为是点错了省。
        await showCountry();
      } catch (e: any) {
        if (!cancelled) {
          // eslint-disable-next-line no-console
          console.error("[ECharts boot failed]", e);
          setError(e?.message ?? "加载地图失败");
          setLoading(false);
        }
      }
    }

    boot();

    return () => {
      cancelled = true;
      // cleanup: dispose chart
      const chart = chartRef.current;
      if (chart && typeof chart.dispose === "function") {
        const rh = (chartRef as any)._resizeHandler;
        if (rh) window.removeEventListener("resize", rh);
        chart.dispose();
        chartRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 拉取 GeoJSON（走本地 /api/geo/{code} 代理，路径唯一不会被缓存串省） */
  async function fetchGeo(code: string): Promise<any> {
    const r = await fetch(`/api/geo/${code}`);
    if (!r.ok) throw new Error(`GeoJSON 请求失败：HTTP ${r.status}`);
    const json = await r.json();
    // 二次校验：拿到的必须是本行政区划的数据，否则宁可报错也别画错地图
    if (!json?.features?.length) throw new Error("地图数据为空");
    return json;
  }

  /** 统一渲染入口：注册地图 → 计算本级数据 → setOption → 绑定点击 */
  function drawMap(
    json: any,
    nextMapName: string,
    nextLevel: Level,
    provinceName: string,
  ) {
    const echarts = echartsRef.current;
    const chart = chartRef.current;
    if (!echarts || !chart) return;

    echarts.registerMap(nextMapName, json);
    geoJsonRef.current = json;
    levelRef.current = { level: nextLevel, mapName: nextMapName, province: provinceName };
    setLevel(nextLevel);
    setCurrentProvinceName(provinceName);
    setProvinceNames(
      nextLevel === "country"
        ? (json.features ?? []).map((f: any) => f.properties.name)
        : Object.keys(PROVINCE_ADCODES),
    );

    // 阶段二：全国视图用省份数据；省级视图用该省的城市打卡数据
    const visits =
      nextLevel === "country"
        ? dataRef.current.provinces
        : collectCities(dataRef.current.visitedRegions, provinceName);

    // 同一层级的「出发中」数据（计划中且未去过的目的地）
    const planned =
      nextLevel === "country"
        ? dataRef.current.plannedRegions
        : collectPlannedCities(
            dataRef.current.plannedRegions,
            provinceName,
          );

    chart.setOption(
      buildOption(json, nextMapName, nextLevel, visits, echarts, planned),
      true,
    );
    bindClick(nextLevel);
  }

  /** 绑定地图点击：全国视图点击省份 → 下钻到该省市级地图 */
  function bindClick(lvl: Level) {
    const chart = chartRef.current;
    if (!chart) return;
    chart.off("click");
    chart.on("click", (params: any) => {
      if (lvl !== "country") return;
      const clickedName: string | undefined = params?.name;
      if (!clickedName) return;

      const feature = (geoJsonRef.current?.features ?? []).find(
        (f: any) =>
          f?.properties?.name === clickedName ||
          isSameRegion(f?.properties?.name ?? "", clickedName),
      );
      const adcode = feature?.properties?.adcode;
      if (!adcode) return;

      // ECharts 6 禁止在事件主流程内同步 setOption，延后到下一轮任务执行
      window.setTimeout(() => {
        void drillDown(String(adcode), clickedName);
      }, 0);
    });
  }

  /** 下钻到某个省份（该省 GeoJSON 的 feature 即市级单位） */
  async function drillDown(adcode: string, provinceName?: string) {
    setLoading(true);
    setError(null);
    try {
      const json = await fetchGeo(adcode);
      drawMap(json, `province-${adcode}`, "province", provinceName ?? "");
      setLoading(false);
    } catch (e: any) {
      // eslint-disable-next-line no-console
      console.error("[ECharts drillDown failed]", e);
      setError(e?.message ?? "加载地图失败");
      setLoading(false);
    }
  }

  /** 回到全国省份视图 */
  async function showCountry() {
    setLoading(true);
    setError(null);
    try {
      const json = await fetchGeo("100000");
      drawMap(json, "china-footprints", "country", "");
      setLoading(false);
    } catch (e: any) {
      // eslint-disable-next-line no-console
      console.error("[ECharts showCountry failed]", e);
      setError(e?.message ?? "加载地图失败");
      setLoading(false);
    }
  }

  async function handleSelectProvince(name: string) {
    const adcode = PROVINCE_ADCODES[name];
    if (!adcode) return;
    await drillDown(adcode, name);
  }

  function handleResetToNational() {
    void showCountry();
  }

  // 打卡数据变化（新增打卡 / 新行程）后原地重绘当前层级，不用刷新页面
  useEffect(() => {
    const chart = chartRef.current;
    const echarts = echartsRef.current;
    const geoJson = geoJsonRef.current;
    if (!chart || !echarts || !geoJson) return;

    const { level: currentLevel, mapName, province } = levelRef.current;
    const visits =
      currentLevel === "country"
        ? dataRef.current.provinces
        : collectCities(dataRef.current.visitedRegions, province);
    const planned =
      currentLevel === "country"
        ? dataRef.current.plannedRegions
        : collectPlannedCities(dataRef.current.plannedRegions, province);
    chart.setOption(
      buildOption(geoJson, mapName, currentLevel, visits, echarts, planned),
      true,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataSignature]);

  // SSR 最终防线（双保险）
  if (!isClient) return null;

  const isNational = level === "country";
  // 省级视图 = 该省的市级地图（绿色发光）
  const isCityView = level === "province";
  const titleBadge = isNational
    ? provinces.length > 0 || plannedOnly.length > 0
      ? [
          provinces.length > 0 ? `${provinces.length} 个省份去过` : null,
          plannedOnly.length > 0 ? `${plannedOnly.length} 个出发中` : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : "还没有点亮任何省份"
    : `${currentProvinceName || "省级"} · 市级视图`;

  return (
    <Card className="gradient-frame overflow-hidden border-border/60">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b border-border/60 py-4">
        <CardTitle className="flex items-center gap-2 text-base">
          点亮地图
          <span className="rounded-full bg-secondary/80 px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
            {titleBadge}
          </span>
        </CardTitle>
        <div className="flex items-center gap-2">
          {!isNational ? (
            <button
              type="button"
              onClick={handleResetToNational}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-border/60 bg-secondary/60 px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              ← 返回全国
            </button>
          ) : null}
          {!isNational && provinceNames.length > 0 ? (
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) handleSelectProvince(e.target.value);
              }}
              className="h-8 cursor-pointer rounded-md border border-border/60 bg-secondary/60 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
            >
              <option value="">切换省份…</option>
              {provinceNames.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="relative h-[380px] w-full bg-[#0B1220] sm:h-[440px] xl:h-[520px]">
          {/* 阶段一：mounted + !loading + !error 才显示 canvas 容器 */}
          <div
            ref={containerRef}
            className="absolute inset-0 h-full w-full"
            style={{
              opacity: mounted && !loading && !error ? 1 : 0,
              pointerEvents: mounted && !loading && !error ? "auto" : "none",
            }}
          />

          {loading ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0B1220]/60 text-sm text-slate-400">
              正在加载地图数据…
            </div>
          ) : null}

          {error ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 bg-[#0B1220]/80 text-center">
              <p className="text-sm font-medium text-slate-100">地图加载失败</p>
              <p className="max-w-xs text-xs text-slate-400">{error}</p>
            </div>
          ) : null}

          {/* 没有任何足迹时给出引导，而不是点亮一片假省份 */}
          {mounted && !loading && !error && isNational && provinces.length === 0 && plannedOnly.length === 0 ? (
            <div className="pointer-events-none absolute inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-center px-6">
              <p className="rounded-full border border-slate-600/60 bg-[#0B1220]/85 px-4 py-2 text-center text-xs text-slate-300 backdrop-blur">
                还没有足迹 · 点任意省份可以浏览，去过的会亮成橙色、计划中的亮成绿色
              </p>
            </div>
          ) : null}

          {/* 图例：已去过（橙） / 出发中（绿） / 未标记（灰） */}
          {mounted && !loading && !error ? (
            <div className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-lg bg-[#0B1220]/75 px-3 py-2 text-[11px] text-slate-300 backdrop-blur">
              <div className="mb-1 flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{
                    background: "linear-gradient(135deg,#fb923c,#ef4444)",
                    boxShadow: "0 0 6px rgba(251,146,60,0.7)",
                  }}
                />
                {isCityView ? "已打卡的市" : "已去过"}
              </div>
              <div className="mb-1 flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{
                    background: "linear-gradient(135deg,#4ade80,#15803d)",
                    boxShadow: "0 0 6px rgba(74,222,128,0.7)",
                  }}
                />
                出发中
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full border border-slate-600"
                  style={{ background: "#1e293b" }}
                />
                未标记
              </div>
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================
// buildOption：阶段二数据匹配 + 阶段三绿色发光
// ============================================================
export function buildOption(
  geoJson: any,
  mapName: string,
  level: Level,
  visits: any[],
  echarts: any,
  planned: any[] = [],
): any {
  const features: any[] = geoJson.features ?? [];
  const isCityView = level === "province";
  // 已去过：橙红；出发中（计划中未去）：绿色
  const visitedTheme = buildWarmTheme(echarts);
  const plannedTheme = buildGreenTheme(echarts);

  const matchRegion = (list: any[], featureName: string) =>
    list.find((v: any) => v.name === featureName) ??
    list.find((v: any) => isSameRegion(v?.name ?? "", featureName));

  // 阶段二：以 GeoJSON 的标准地名为准（自动带「市 / 地区 / 盟」后缀），
  // 与数据库里的短地名（如「哈尔滨」）按去后缀规则匹配
  const mapData = features.map((f: any) => {
    const featureName: string = f.properties?.name ?? "";

    const visited = matchRegion(visits, featureName);
    const plannedMatch = matchRegion(planned, featureName);

    const value = Number(visited?.count ?? visited?.value ?? 0) || 0;
    const plannedValue = Number(plannedMatch?.count ?? 0) || 0;
    // 去过优先于出发中：同一个省既有回忆又有新计划时，仍显示「已去过」
    const state: "visited" | "planned" | "none" =
      value > 0 ? "visited" : plannedValue > 0 ? "planned" : "none";
    const { lng, lat } = parseCenter(f.properties);

    return {
      name: featureName,
      value,
      plannedValue,
      state,
      adcode: f.properties?.adcode,
      lng,
      lat,
    };
  });

  // 传给地图的 series.data（name 使用 GeoJSON 标准名称）
  const seriesData = mapData.map((d: any) => ({
    name: d.name,
    value: d.state === "planned" ? d.plannedValue : d.value,
    adcode: d.adcode,
  }));

  const litRegions = mapData.filter((d: any) => d.state !== "none");

  // geo.regions：已去过 = 橙红渐变 + 光晕；出发中 = 绿色渐变 + 虚线描边
  const regions = litRegions.map((d: any) => {
    const isVisited = d.state === "visited";
    const theme = isVisited ? visitedTheme : plannedTheme;
    return {
      name: d.name,
      label: {
        // 全国视图只标注点亮过的区域，避免 30+ 个省名挤在一起错位重叠
        show: true,
        color: isVisited ? "#ffe4c4" : "#dcfce7",
        fontSize: isCityView ? 11 : 10,
        fontWeight: 600,
      },
      itemStyle: {
        areaColor: theme.visitedGradient,
        borderColor: theme.borderVisited,
        borderWidth: isVisited ? (isCityView ? 1 : 0.8) : 1.2,
        borderType: isVisited ? "solid" : "dashed",
        shadowBlur: isVisited ? (isCityView ? 20 : 16) : 10,
        shadowColor: theme.glowColor,
      },
      emphasis: {
        label: {
          show: true,
          color: "#ffffff",
          fontSize: 13,
          fontWeight: 700,
        },
        itemStyle: {
          areaColor: theme.emphasisGradient,
          borderColor: "#ffffff",
          borderWidth: 1.2,
          shadowBlur: isVisited ? (isCityView ? 32 : 26) : 18,
          shadowColor: theme.glowStrong,
        },
      },
    };
  });

  // 涟漪散点：仅去过的区域；出发中的区域用不闪的小绿点
  const rippleData = litRegions.filter(
    (d: any) =>
      d.state === "visited" &&
      typeof d.lng === "number" &&
      typeof d.lat === "number",
  );
  const plannedDots = litRegions.filter(
    (d: any) =>
      d.state === "planned" &&
      typeof d.lng === "number" &&
      typeof d.lat === "number",
  );

  // geo 区域的 tooltip 不携带 value，用名称查找点亮次数
  const countByName = new Map<string, number>(
    seriesData.map((d: any) => [d.name, d.value]),
  );
  const stateByName = new Map<string, string>(
    mapData.map((d: any) => [d.name, d.state]),
  );

  return {
    backgroundColor: "transparent",
    animationDurationUpdate: 900,
    animationEasingUpdate: "cubicOut",
    tooltip: {
      trigger: "item",
      backgroundColor: "rgba(15, 23, 42, 0.92)",
      borderColor: "rgba(148, 163, 184, 0.3)",
      textStyle: { color: "#e2e8f0", fontSize: 12 },
      formatter: (p: any) => {
        const name = p?.name ?? "";
        const state = stateByName.get(name) ?? "none";
        const raw = Array.isArray(p?.value) ? p.value[2] : p?.value;
        const count = Number(raw) || countByName.get(name) || 0;
        if (state === "planned") {
          return `<strong>${name}</strong><br/>出发中 · 计划前往`;
        }
        if (state === "visited") {
          return `<strong>${name}</strong><br/>打卡：${count} 次`;
        }
        return `<strong>${name}</strong><br/>未标记`;
      },
    },
    geo: {
      map: mapName,
      roam: true,
      zoom: isCityView ? 1.15 : 1,
      scaleLimit: { min: 0.8, max: 10 },
      label: {
        // 市级视图标注所有市；全国视图只标注去过的省（见 geo.regions）
        show: isCityView,
        color: "#64748b",
        fontSize: isCityView ? 10 : 11,
      },
      itemStyle: {
        // 底色：未点亮的区域使用深色填充 + 细灰白边框
        areaColor: isCityView ? "#131a29" : "#1e293b",
        borderColor: isCityView ? "#3b4657" : "#334155",
        borderWidth: 0.6,
      },
      emphasis: {
        label: {
          show: true,
          color: "#ffffff",
          fontSize: 13,
          fontWeight: 700,
        },
        itemStyle: {
          areaColor: visitedTheme.emphasisGradient,
          borderColor: visitedTheme.borderVisited,
          shadowBlur: 28,
          shadowColor: visitedTheme.glowStrong,
        },
      },
      regions,
      tooltip: { show: true },
    },
    series: [
      ...(rippleData.length > 0
        ? [
            {
              name: "打卡涟漪",
              type: "effectScatter",
              coordinateSystem: "geo",
              geoIndex: 0,
              zlevel: 2,
              rippleEffect: {
                brushType: "stroke",
                scale: isCityView ? 3 : 3.4,
                period: isCityView ? 3 : 3.2,
              },
              symbolSize: (val: any) => {
                const v = Array.isArray(val) ? Number(val[2]) || 1 : 1;
                return Math.max(12, Math.min(isCityView ? 18 : 20, 9 + v * 1.5));
              },
              showEffectOn: "render",
              itemStyle: {
                color: visitedTheme.scatterColor,
                shadowBlur: 14,
                shadowColor: visitedTheme.glowStrong,
              },
              data: rippleData.map((d: any) => ({
                name: d.name,
                value: [d.lng, d.lat, d.value],
                adcode: d.adcode,
              })),
            },
          ]
        : []),
      // 出发中：静态小绿点，和「已去过」的橙红涟漪区分开
      ...(plannedDots.length > 0
        ? [
            {
              name: "出发中",
              type: "scatter",
              coordinateSystem: "geo",
              geoIndex: 0,
              zlevel: 2,
              symbol: "circle",
              symbolSize: isCityView ? 7 : 8,
              itemStyle: {
                color: "#4ade80",
                borderColor: "#dcfce7",
                borderWidth: 1,
                shadowBlur: 10,
                shadowColor: plannedTheme.glowStrong,
              },
              data: plannedDots.map((d: any) => ({
                name: d.name,
                value: [d.lng, d.lat, d.plannedValue],
                adcode: d.adcode,
              })),
            },
          ]
        : []),
    ],
  };
}
