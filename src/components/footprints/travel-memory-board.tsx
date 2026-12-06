"use client";

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { CheckInPhoto } from "@/components/footprints/checkin-photo";
import type { FootprintPlace } from "@/components/footprints/types";

// ============================================================
// 第二步：经纬度 → 屏幕坐标映射
// ============================================================

/** 中国大致经纬度范围 */
const LNG_MIN = 73;
const LNG_MAX = 135;
const LAT_MIN = 3;
const LAT_MAX = 53;

/** 四周留白（百分比），避免节点与照片贴边 */
const PAD_PCT = 6;

/** 墨卡托纬度（单位：度），保证经纬两个方向的缩放系数一致，不会拉扁 */
function mercLat(lat: number): number {
  const clamped = Math.max(-85, Math.min(85, lat)) * (Math.PI / 180);
  return Math.log(Math.tan(Math.PI / 4 + clamped / 2)) / (Math.PI / 180);
}

const MERC_MIN = mercLat(LAT_MIN);
const MERC_MAX = mercLat(LAT_MAX);

function clampRange(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

/**
 * 经纬度 → 屏幕坐标（墨卡托等比例投影）。
 * 经度与纬度共用同一个缩放系数，并按容器等比适配，
 * 避免原先「横纵各自拉伸」导致中国版图被压扁。
 */
export function getMapPosition(
  lng: number,
  lat: number,
  width: number,
  height: number,
): { xPct: number; yPct: number; x: number; y: number } {
  const pad = (Math.min(width, height) * PAD_PCT) / 100;
  const availW = Math.max(1, width - pad * 2);
  const availH = Math.max(1, height - pad * 2);

  const k = Math.min(availW / (LNG_MAX - LNG_MIN), availH / (MERC_MAX - MERC_MIN));
  const offsetX = width / 2 - ((LNG_MIN + LNG_MAX) / 2) * k;
  const offsetY = height / 2 + ((MERC_MIN + MERC_MAX) / 2) * k;

  const safeLng = clampRange(lng, LNG_MIN, LNG_MAX);
  const safeLat = clampRange(lat, LAT_MIN, LAT_MAX);

  const x = offsetX + safeLng * k;
  const y = offsetY - mercLat(safeLat) * k;

  return {
    x,
    y,
    xPct: width > 0 ? (x / width) * 100 : 0,
    yPct: height > 0 ? (y / height) * 100 : 0,
  };
}

/** 稳定哈希，保证同一 id 每次渲染得到同样的「随机」值（避免水合错位） */
function hashSeed(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h) || 1;
}

function seededUnit(seed: number, salt: number): number {
  const v = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * 防重叠偏移（Jitter）：同一城市有多张照片时，坐标会重合，
 * 这里基于 id 生成稳定的 ±spreadPct 偏移，让照片自然散落。
 */
export function applyJitter(
  seedKey: string,
  spreadPct: number,
): { dxPct: number; dyPct: number } {
  const seed = hashSeed(seedKey);
  return {
    dxPct: (seededUnit(seed, 1) - 0.5) * 2 * spreadPct,
    dyPct: (seededUnit(seed, 2) - 0.5) * 2 * spreadPct,
  };
}

/** 初始旋转角度：-15° ~ 15° */
function rotationFor(id: string): number {
  return (seededUnit(hashSeed(id), 3) - 0.5) * 2 * 15;
}

/** 二次贝塞尔「毛线」路径：从城市图钉弯向照片 */
function threadPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seedKey: string,
): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const dir = seededUnit(hashSeed(seedKey), 4) > 0.5 ? 1 : -1;
  const curve = Math.min(len * 0.22, 60) * dir;
  // 控制点取中点沿法线方向偏移 → 自然弯曲
  const cx = mx + (-dy / len) * curve;
  const cy = my + (dx / len) * curve;
  return `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
}

// ============================================================
// 复古颗粒纹理（内联 SVG noise，无外部图片、无跨域）
// ============================================================
const GRAIN_TEXTURE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='140' height='140' filter='url(%23n)'/%3E%3C/svg%3E\")";

// ============================================================
// Mock 数据（5 张假照片 / 假坐标）—— 无真实数据时自动启用
// ============================================================
const MOCK_PLACES: FootprintPlace[] = [
  {
    id: "mock-harbin",
    name: "哈尔滨",
    lat: 45.8,
    lng: 126.53,
    tripId: "mock-1",
    tripTitle: "北国冬日",
    transportMode: "plane",
    dateLabel: "2025-01-06",
    notes: [],
    photoKeys: ["/memories/hongyadong.jpg"],
    photoCount: 1,
  },
  {
    id: "mock-hangzhou",
    name: "杭州",
    lat: 30.28,
    lng: 120.15,
    tripId: "mock-2",
    tripTitle: "江南慢行",
    transportMode: "train",
    dateLabel: "2025-04-12",
    notes: [],
    photoKeys: ["/memories/jiefangbei.jpg"],
    photoCount: 1,
  },
  {
    id: "mock-chongqing",
    name: "重庆",
    lat: 29.56,
    lng: 106.55,
    tripId: "mock-3",
    tripTitle: "山城烟火",
    transportMode: "train",
    dateLabel: "2025-05-20",
    notes: [],
    // 同一城市两张照片 → 触发防重叠偏移
    photoKeys: ["/memories/hongyadong-detail.jpg", "/memories/wanzam-noodles.jpg"],
    photoCount: 2,
  },
  {
    id: "mock-guangzhou",
    name: "广州",
    lat: 23.13,
    lng: 113.27,
    tripId: "mock-4",
    tripTitle: "岭南早茶",
    transportMode: "car",
    dateLabel: "2025-09-01",
    notes: [],
    photoKeys: ["/memories/nanshan-night.jpg"],
    photoCount: 1,
  },
];

// ============================================================
// 底图轮廓：复用已有的 /api/geo 代理（非地图库，纯 GeoJSON → SVG）
// ============================================================
type GeoJsonRing = [number, number][];
type GeoJsonFeature = {
  geometry?: { type: string; coordinates: unknown } | null;
};
type ChinaOutline = { features?: GeoJsonFeature[] };

async function loadChinaOutline(): Promise<ChinaOutline | null> {
  try {
    const res = await fetch("/api/geo?code=100000&full=false");
    if (!res.ok) return null;
    return (await res.json()) as ChinaOutline;
  } catch {
    return null;
  }
}

/** 把 GeoJSON 环按同一套映射转成 SVG path，保证底图与节点坐标对齐 */
function buildOutlinePaths(
  outline: ChinaOutline | null,
  width: number,
  height: number,
): string[] {
  const paths: string[] = [];
  for (const feature of outline?.features ?? []) {
    const geometry = feature?.geometry;
    if (!geometry) continue;
    const polygons: GeoJsonRing[][] =
      geometry.type === "Polygon"
        ? [geometry.coordinates as GeoJsonRing[]]
        : geometry.type === "MultiPolygon"
          ? (geometry.coordinates as GeoJsonRing[][])
          : [];

    for (const polygon of polygons) {
      for (const ring of polygon) {
        const d = ring
          .map((point, index) => {
            const { x, y } = getMapPosition(point[0], point[1], width, height);
            return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(" ");
        if (d) paths.push(`${d} Z`);
      }
    }
  }
  return paths;
}

// ============================================================
// 拍立得卡片
// ============================================================
function PolaroidCard({
  photo,
  city,
  rotation,
  hovered,
  dimmed,
  onHover,
  onLeave,
  onOpen,
}: {
  photo: string;
  city: string;
  rotation: number;
  hovered: boolean;
  dimmed: boolean;
  onHover: () => void;
  onLeave: () => void;
  onOpen: () => void;
}) {
  return (
    <motion.div
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      onFocus={onHover}
      onBlur={onLeave}
      onClick={onOpen}
      role="button"
      tabIndex={0}
      aria-label={`${city} 的旅行照片`}
      initial={{ opacity: 0, y: -48 }}
      animate={{
        opacity: dimmed ? 0.3 : 1,
        y: 0,
        rotate: hovered ? 0 : rotation,
        scale: hovered ? 1.2 : 1,
        filter: dimmed ? "grayscale(1)" : "grayscale(0)",
      }}
      transition={{ type: "spring", stiffness: 260, damping: 20 }}
      className="cursor-pointer rounded-[3px] bg-white p-1.5 pb-3 shadow-[0_6px_14px_rgba(74,52,20,0.26)] outline-none focus-visible:ring-2 focus-visible:ring-red-400"
    >
      <CheckInPhoto
        photo={photo}
        alt={city}
        className="h-[54px] w-[54px] object-cover"
      />
      <p className="mt-1 max-w-[54px] truncate text-center text-[8px] tracking-wide text-stone-600">
        {city}
      </p>
    </motion.div>
  );
}

// ============================================================
// 主组件：旅行线索墙
// ============================================================
export function TravelMemoryBoard({
  places,
  active = true,
  onSelect,
  height = 600,
  maxOnMobile = 6,
}: {
  /** 真实打卡数据；为空时自动使用 5 张假照片的 Mock 数据 */
  places?: FootprintPlace[];
  active?: boolean;
  onSelect?: (place: FootprintPlace) => void;
  height?: number;
  /** 移动端最多展示的照片数量（限制最近的 N 张） */
  maxOnMobile?: number;
}) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [isNarrow, setIsNarrow] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [outline, setOutline] = useState<ChinaOutline | null>(null);
  const [outlineFailed, setOutlineFailed] = useState(false);

  // 容器尺寸测量（含 hidden 切换后重新测量）
  const measure = useCallback(() => {
    const el = boardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setSize({ width: rect.width, height: rect.height });
    }
  }, []);

  useEffect(() => {
    measure();
    const el = boardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  useEffect(() => {
    const frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [active, measure]);

  // 移动端断点
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const update = () => setIsNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // 加载中国轮廓
  useEffect(() => {
    let alive = true;
    loadChinaOutline().then((data) => {
      if (!alive) return;
      if (data) setOutline(data);
      else setOutlineFailed(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const source = places && places.length > 0 ? places : MOCK_PLACES;
  const usingMock = !(places && places.length > 0);

  // 第三步：只提取带照片的打卡记录，一条照片 = 一张拍立得
  const photos = useMemo(() => {
    const list = source
      .filter((place) => place.photoKeys.length > 0)
      .flatMap((place) =>
        place.photoKeys.map((key, index) => ({
          id: `${place.id}#${index}`,
          nodeId: place.id,
          city: place.name,
          photo: key,
          place,
        })),
      );
    return isNarrow ? list.slice(0, maxOnMobile) : list;
  }, [source, isNarrow, maxOnMobile]);

  const nodes = useMemo(() => {
    const seen = new Map<string, FootprintPlace>();
    photos.forEach((item) => seen.set(item.place.id, item.place));
    return Array.from(seen.values());
  }, [photos]);

  const boardHeight = isNarrow ? Math.min(height, 520) : height;
  const ready = size.width > 0 && size.height > 0;

  // 坐标计算：节点（图钉）用真实坐标，照片在真实坐标上叠加防重叠偏移
  const layout = useMemo(() => {
    if (!ready) return null;
    const nodePoints = nodes.map((node) => ({
      node,
      pos: getMapPosition(node.lng, node.lat, size.width, size.height),
    }));
    const photoPoints = photos.map((item) => {
      const base = getMapPosition(
        item.place.lng,
        item.place.lat,
        size.width,
        size.height,
      );
      const { dxPct, dyPct } = applyJitter(item.id, 5);
      return {
        item,
        x: base.x + (dxPct / 100) * size.width,
        y: base.y + (dyPct / 100) * size.height,
      };
    });
    return { nodePoints, photoPoints };
  }, [ready, nodes, photos, size]);

  const outlinePaths = useMemo(
    () =>
      outline && ready ? buildOutlinePaths(outline, size.width, size.height) : [],
    [outline, ready, size],
  );

  const nodePointById = useMemo(() => {
    const map = new Map<
      string,
      { x: number; y: number }
    >();
    layout?.nodePoints.forEach(({ node, pos }) =>
      map.set(node.id, { x: pos.x, y: pos.y }),
    );
    return map;
  }, [layout]);

  return (
    <div className="overflow-hidden rounded-2xl border border-border/60 shadow-sm">
      {/* 顶部信息条 */}
      <div className="flex items-center justify-between gap-3 border-b border-primary/10 bg-[#EFE6CF] px-4 py-3">
        <div className="flex items-center gap-2 text-base font-semibold text-[#6b4f22]">
          旅行线索墙
          <span className="rounded-full bg-[#e0d3b3] px-2 py-0.5 text-[11px] font-normal text-[#8a6d3b]">
            {usingMock ? "示例预览" : `${nodes.length} 个城市 · ${photos.length} 张照片`}
          </span>
        </div>
      </div>

      {/* 线索墙主体 */}
      <div
        ref={boardRef}
        className="relative w-full overflow-hidden bg-[#F5EEDB]"
        style={{ height: boardHeight }}
      >
        {/* 颗粒纹理 */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: GRAIN_TEXTURE,
            opacity: 0.28,
            mixBlendMode: "multiply",
          }}
        />
        {/* 做旧晕影 */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 42%, transparent 52%, rgba(120,88,36,0.22) 100%)",
          }}
        />

        {/* 第一步：中国轮廓 SVG 底托 */}
        {ready ? (
          <svg
            className="pointer-events-none absolute inset-0 z-0"
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
          >
            {outlinePaths.length > 0 ? (
              outlinePaths.map((d, index) => (
                <path
                  key={index}
                  d={d}
                  fill="rgba(214,197,158,0.42)"
                  stroke="#b79f6c"
                  strokeWidth={1.1}
                />
              ))
            ) : outlineFailed ? (
              // 轮廓加载失败时的简单色块兜底
              <rect
                x={size.width * 0.08}
                y={size.height * 0.1}
                width={size.width * 0.84}
                height={size.height * 0.8}
                fill="rgba(214,197,158,0.42)"
                stroke="#b79f6c"
                strokeWidth={1.1}
                rx={12}
              />
            ) : null}
          </svg>
        ) : null}

        {/* 第三步：毛线连线（SVG 虚线 / 悬浮高亮为实线发光） */}
        {ready && layout ? (
          <svg
            className="pointer-events-none absolute inset-0 z-20"
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
          >
            {layout.photoPoints.map(({ item, x, y }) => {
              const from = nodePointById.get(item.nodeId);
              if (!from) return null;
              const activeThread = hoveredId === item.id;
              return (
                <path
                  key={item.id}
                  d={threadPath(from.x, from.y, x, y, item.id)}
                  fill="none"
                  stroke={activeThread ? "#dc2626" : "#b91c1c"}
                  strokeWidth={activeThread ? 3 : 1.5}
                  strokeDasharray={activeThread ? undefined : "4 2"}
                  style={{
                    filter: activeThread
                      ? "drop-shadow(0 0 6px rgba(255,0,0,0.8))"
                      : "none",
                  }}
                />
              );
            })}
          </svg>
        ) : null}

        {/* 城市图钉 + 城市名 */}
        {ready && layout
          ? layout.nodePoints.map(({ node, pos }) => (
              <div
                key={node.id}
                className="absolute z-30 -translate-x-1/2 -translate-y-1/2"
                style={{ left: pos.x, top: pos.y }}
              >
                <div className="h-3 w-3 rounded-full bg-red-600 shadow-[0_0_0_3px_rgba(185,28,28,0.22)]" />
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm bg-[#F5EEDB]/85 px-1 text-[10px] font-medium tracking-wide text-red-800">
                  {node.name}
                </span>
              </div>
            ))
          : null}

        {/* 拍立得照片 */}
        {ready && layout
          ? layout.photoPoints.map(({ item, x, y }) => (
              <div
                key={item.id}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: x, top: y, zIndex: hoveredId === item.id ? 40 : 10 }}
              >
                <PolaroidCard
                  photo={item.photo}
                  city={item.city}
                  rotation={rotationFor(item.id)}
                  hovered={hoveredId === item.id}
                  dimmed={hoveredId !== null && hoveredId !== item.id}
                  onHover={() => setHoveredId(item.id)}
                  onLeave={() => setHoveredId(null)}
                  onOpen={() => onSelect?.(item.place)}
                />
              </div>
            ))
          : null}

        {/* 加载占位 */}
        {!ready ? (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[#8a6d3b]">
            正在铺开线索墙…
          </div>
        ) : null}
      </div>
    </div>
  );
}
