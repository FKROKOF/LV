"use client";

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { CheckInPhoto } from "@/components/footprints/checkin-photo";
import type { FootprintPlace } from "@/components/footprints/types";

// ============================================================
// 投影：墨卡托（等比例，修复原先线性映射导致的横向拉伸）
// ============================================================

/** 中国大致经纬度范围 */
const LNG_MIN = 73;
const LNG_MAX = 135;
const LAT_MIN = 3;
const LAT_MAX = 53;

/** 四周留白（百分比），避免节点与照片贴边 */
const PAD_PCT = 6;

function clampRange(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

/** 墨卡托纬度（单位：度），经纬共用同一缩放系数，避免版图被拉扁 */
function mercLat(lat: number): number {
  const rad = clampRange(lat, LAT_MIN, LAT_MAX) * (Math.PI / 180);
  return Math.log(Math.tan(Math.PI / 4 + rad / 2)) / (Math.PI / 180);
}

const MERC_LAT_MIN = mercLat(LAT_MIN);
const MERC_LAT_MAX = mercLat(LAT_MAX);

type Projector = (lng: number, lat: number) => { x: number; y: number };

/**
 * 生成等比例投影：经度 → x，纬度（墨卡托）→ y，
 * 用同一个缩放系数 k 保证中国版图不被拉扁/拉长。
 */
function createProjection(width: number, height: number): Projector {
  const factor = (100 - PAD_PCT * 2) / 100; // PAD_PCT = 6 → 0.88
  const k = Math.min(
    (width * factor) / (LNG_MAX - LNG_MIN),
    (height * factor) / (MERC_LAT_MAX - MERC_LAT_MIN),
  );
  const offsetX = width / 2 - ((LNG_MIN + LNG_MAX) / 2) * k;
  const offsetY = height / 2 + ((MERC_LAT_MIN + MERC_LAT_MAX) / 2) * k;
  return (lng: number, lat: number) => ({
    x: offsetX + clampRange(lng, LNG_MIN, LNG_MAX) * k,
    y: offsetY - mercLat(clampRange(lat, LAT_MIN, LAT_MAX)) * k,
  });
}

/**
 * 经纬度 → 屏幕坐标（等比例投影，非拉伸）。
 * 保留该函数供外部复用。
 */
export function getMapPosition(
  lng: number,
  lat: number,
  width: number,
  height: number,
): { xPct: number; yPct: number; x: number; y: number } {
  const project = createProjection(width, height);
  const { x, y } = project(lng, lat);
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
 * 防重叠偏移（Jitter）：同一城市多张照片时坐标会重合，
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
// GeoJSON 类型与加载
// ============================================================
type GeoJsonRing = [number, number][];
type GeoJsonFeature = {
  properties?: {
    name?: string;
    adcode?: number | string;
    center?: [number, number] | null;
    centroid?: [number, number] | null;
  };
  geometry?: { type: string; coordinates: unknown } | null;
};
type ChinaOutline = { features?: GeoJsonFeature[] };

const geoCache = new Map<string, ChinaOutline>();

async function fetchGeo(code: string): Promise<ChinaOutline | null> {
  const cached = geoCache.get(code);
  if (cached) return cached;
  try {
    const res = await fetch(`/api/geo?code=${code}`);
    if (!res.ok) return null;
    const data = (await res.json()) as ChinaOutline;
    geoCache.set(code, data);
    return data;
  } catch {
    return null;
  }
}

/** 遍历 feature 的所有环（Polygon / MultiPolygon） */
function featureRings(feature: GeoJsonFeature): GeoJsonRing[] {
  const geometry = feature?.geometry;
  if (!geometry) return [];
  if (geometry.type === "Polygon") {
    return geometry.coordinates as GeoJsonRing[];
  }
  if (geometry.type === "MultiPolygon") {
    return (geometry.coordinates as GeoJsonRing[][]).flat();
  }
  return [];
}

/** 把 GeoJSON 环转成 SVG path（同一套投影，保证与节点对齐） */
function ringsToPaths(
  rings: GeoJsonRing[],
  project: Projector,
): string[] {
  return rings
    .map((ring) => {
      const d = ring
        .map((point, index) => {
          const { x, y } = project(point[0], point[1]);
          return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(" ");
      return d ? `${d} Z` : "";
    })
    .filter(Boolean);
}

/** 计算 feature 在投影后的像素包围盒 */
function featureBounds(feature: GeoJsonFeature, project: Projector) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ring of featureRings(feature)) {
    for (const point of ring) {
      const { x, y } = project(point[0], point[1]);
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, minY, maxX, maxY };
}

/** feature 的近似中心点（包围盒中点），用于摆放地名标签 */
function featureCenter(feature: GeoJsonFeature, project: Projector) {
  const bounds = featureBounds(feature, project);
  if (!bounds) return null;
  return {
    x: (bounds.minX + bounds.maxX) / 2,
    y: (bounds.minY + bounds.maxY) / 2,
    width: bounds.maxX - bounds.minX,
    height: bounds.maxY - bounds.minY,
  };
}

// ============================================================
// 拍立得卡片（尺寸缩小）
// ============================================================
function PolaroidCard({
  photo,
  city,
  count,
  rotation,
  hovered,
  dimmed,
  onHover,
  onLeave,
  onOpen,
}: {
  photo: string;
  city: string;
  count: number;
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
        scale: hovered ? 1.35 : 1,
        filter: dimmed ? "grayscale(1)" : "grayscale(0)",
      }}
      transition={{ type: "spring", stiffness: 260, damping: 20 }}
      className="relative cursor-pointer rounded-[3px] bg-white p-1.5 pb-3 shadow-[0_6px_14px_rgba(74,52,20,0.26)] outline-none focus-visible:ring-2 focus-visible:ring-red-400"
    >
      <CheckInPhoto
        photo={photo}
        alt={city}
        className="h-[54px] w-[54px] object-cover"
      />
      {count > 1 ? (
        <span className="absolute right-1 top-1 rounded-full bg-black/55 px-1 py-[1px] text-[7px] leading-none text-white">
          {count}张
        </span>
      ) : null}
      <p className="mt-1 max-w-[54px] truncate text-center text-[8px] tracking-wide text-stone-600">
        {city}
      </p>
    </motion.div>
  );
}

// ============================================================
// 主组件：旅行线索墙
// ============================================================
type ViewState = { scale: number; tx: number; ty: number };
type LevelEntry = { code: string; name: string };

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
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [isNarrow, setIsNarrow] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [geo, setGeo] = useState<ChinaOutline | null>(null);
  const [geoFailed, setGeoFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<ViewState>({ scale: 1, tx: 0, ty: 0 });
  const [trail, setTrail] = useState<LevelEntry[]>([
    { code: "100000", name: "全国" },
  ]);

  const historyRef = useRef<
    { geo: ChinaOutline | null; view: ViewState; trail: LevelEntry[] }[]
  >([]);
  const viewRef = useRef(view);
  viewRef.current = view;

  const movedRef = useRef(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const pinchRef = useRef<Map<number, { x: number; y: number }>>(new Map());

  // 容器尺寸测量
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

  // 全国省级边界
  useEffect(() => {
    let alive = true;
    fetchGeo("100000").then((data) => {
      if (!alive) return;
      if (data) setGeo(data);
      else setGeoFailed(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const source = places && places.length > 0 ? places : MOCK_PLACES;
  const usingMock = !(places && places.length > 0);

  // 只提取带照片的打卡记录，一条照片 = 一张拍立得
  const photos = useMemo(() => {
    const list = source
      .filter((place) => place.photoKeys.length > 0)
      // 一个地点只出一张拍立得：多张照片汇总成一张，首张作为封面
      .map((place) => ({
        id: place.id,
        nodeId: place.id,
        city: place.name,
        photo: place.photoKeys[0],
        count: place.photoKeys.length,
        place,
      }));
    return isNarrow ? list.slice(0, maxOnMobile) : list;
  }, [source, isNarrow, maxOnMobile]);

  const nodes = useMemo(() => {
    const seen = new Map<string, FootprintPlace>();
    photos.forEach((item) => seen.set(item.place.id, item.place));
    return Array.from(seen.values());
  }, [photos]);

  // 实际照片总数（一个地点可能有多张，但只出一张封面）
  const totalPhotos = useMemo(
    () => source.reduce((sum, place) => sum + place.photoKeys.length, 0),
    [source],
  );

  const boardHeight = isNarrow ? Math.min(height, 520) : height;
  const ready = size.width > 0 && size.height > 0;

  const project = useMemo<Projector>(
    () =>
      ready
        ? createProjection(size.width, size.height)
        : () => ({ x: 0, y: 0 }),
    [ready, size],
  );

  // 节点 / 照片位置（都在「未缩放的基础坐标系」下计算，整体随视图变换）
  const layout = useMemo(() => {
    if (!ready) return null;
    const nodePoints = nodes.map((node) => ({
      node,
      pos: project(node.lng, node.lat),
    }));
    const photoPoints = photos.map((item) => {
      const base = project(item.place.lng, item.place.lat);
      const { dxPct, dyPct } = applyJitter(item.id, 6);
      return {
        item,
        x: base.x + (dxPct / 100) * size.width,
        y: base.y + (dyPct / 100) * size.height,
      };
    });
    return { nodePoints, photoPoints };
  }, [ready, nodes, photos, size, project]);

  const nodePointById = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    layout?.nodePoints.forEach(({ node, pos }) =>
      map.set(node.id, { x: pos.x, y: pos.y }),
    );
    return map;
  }, [layout]);

  // ---------------- 缩放 / 拖拽 ----------------
  const zoomAt = useCallback(
    (cx: number, cy: number, factor: number) => {
      setView((prev) => {
        const nextScale = Math.min(14, Math.max(0.9, prev.scale * factor));
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          tx: cx - (cx - prev.tx) * ratio,
          ty: cy - (cy - prev.ty) * ratio,
        };
      });
    },
    [],
  );

  // 原生 wheel 监听（passive: false），否则 React 的 passive 监听无法阻止页面滚动
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(
        event.clientX - rect.left,
        event.clientY - rect.top,
        event.deltaY < 0 ? 1.18 : 1 / 1.18,
      );
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, ready]);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      // 双指 → 记录用于缩放
      if (event.pointerType === "touch") {
        pinchRef.current.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
        });
        if (pinchRef.current.size === 2) return;
      }
      movedRef.current = false;
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: viewRef.current.tx,
        originY: viewRef.current.ty,
      };
    },
    [],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      // 双指缩放
      if (event.pointerType === "touch" && pinchRef.current.has(event.pointerId)) {
        const points = pinchRef.current;
        const previous = points.get(event.pointerId)!;
        const others = Array.from(points.entries()).filter(
          ([id]) => id !== event.pointerId,
        );
        points.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const other = others[0]?.[1];
        if (other) {
          const before = Math.hypot(previous.x - other.x, previous.y - other.y);
          const after = Math.hypot(
            event.clientX - other.x,
            event.clientY - other.y,
          );
          const rect = boardRef.current?.getBoundingClientRect();
          if (rect && before > 0 && after > 0) {
            zoomAt(
              (event.clientX + other.x) / 2 - rect.left,
              (event.clientY + other.y) / 2 - rect.top,
              after / before,
            );
          }
          return;
        }
      }

      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.abs(dx) + Math.abs(dy) > 4) movedRef.current = true;
      setView((prev) => ({
        ...prev,
        tx: drag.originX + dx,
        ty: drag.originY + dy,
      }));
    },
    [zoomAt],
  );

  const endPointer = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    pinchRef.current.delete(event.pointerId);
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }
  }, []);

  // ---------------- 下钻 / 返回 ----------------
  const drillInto = useCallback(
    async (feature: GeoJsonFeature) => {
      const code = feature.properties?.adcode;
      const name = feature.properties?.name ?? "";
      if (!code) return;

      const next = await fetchGeo(String(code));
      if (!next) return;

      const bounds = featureBounds(feature, project);
      historyRef.current.push({
        geo,
        view: viewRef.current,
        trail,
      });
      setGeo(next);
      setTrail((prev) => [...prev, { code: String(code), name }]);

      if (bounds) {
        const w = Math.max(1, bounds.maxX - bounds.minX);
        const h = Math.max(1, bounds.maxY - bounds.minY);
        const nextScale = Math.min(
          14,
          Math.max(1, Math.min((size.width * 0.9) / w, (size.height * 0.9) / h)),
        );
        const centerX = (bounds.minX + bounds.maxX) / 2;
        const centerY = (bounds.minY + bounds.maxY) / 2;
        setView({
          scale: nextScale,
          tx: size.width / 2 - centerX * nextScale,
          ty: size.height / 2 - centerY * nextScale,
        });
      }
    },
    [geo, project, size, trail],
  );

  const goBackLevel = useCallback(() => {
    const previous = historyRef.current.pop();
    if (!previous) return;
    setGeo(previous.geo);
    setView(previous.view);
    setTrail(previous.trail);
  }, []);

  const resetView = useCallback(() => {
    historyRef.current = [];
    setTrail([{ code: "100000", name: "全国" }]);
    setView({ scale: 1, tx: 0, ty: 0 });
    // 复位时同步回到全国边界，避免停留在已下钻的省市图上
    void fetchGeo("100000").then((data) => {
      if (data) setGeo(data);
    });
  }, []);

  const handleFeatureClick = useCallback(
    (feature: GeoJsonFeature) => {
      if (movedRef.current) return;
      setLoading(true);
      drillInto(feature).finally(() => setLoading(false));
    },
    [drillInto],
  );

  const handlePhotoClick = useCallback(
    (place: FootprintPlace) => {
      if (movedRef.current) return;
      onSelect?.(place);
    },
    [onSelect],
  );

  // 照片随地图缩放，但用 sqrt 缓冲，避免深度下钻时照片过大
  const photoCompensation = 1 / Math.sqrt(view.scale);

  // 地名标签：随缩放下钻逐步显示；字号按 1/scale 补偿，保持屏幕上大小稳定
  const mapLabels = (geo?.features ?? []).flatMap((feature) => {
    const name = feature.properties?.name;
    const center = featureCenter(feature, project);
    if (!name || !center) return [];
    const screenW = center.width * view.scale;
    const screenH = center.height * view.scale;
    // 太小的区域先不显示名称，放大后自然出现，避免全国视图标签堆叠
    if (screenW < 26 || screenH < 14) return [];
    return [
      {
        key: String(feature.properties?.adcode ?? name),
        name,
        x: center.x,
        y: center.y,
      },
    ];
  });

  return (
    <div className="overflow-hidden rounded-2xl border border-border/60 shadow-sm">
      {/* 顶部信息条 */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/10 bg-[#EFE6CF] px-4 py-2.5">
        <div className="flex items-center gap-2 text-base font-semibold text-[#6b4f22]">
          旅行线索墙
          <span className="rounded-full bg-[#e0d3b3] px-2 py-0.5 text-[11px] font-normal text-[#8a6d3b]">
            {usingMock
              ? "示例预览"
              : `${nodes.length} 个地点 · ${totalPhotos} 张照片`}
          </span>
        </div>
        <span className="text-[11px] text-[#8a6d3b]">
          滚轮 / 双指缩放 · 拖拽平移 · 点击省市下钻
        </span>
      </div>

      {/* 线索墙主体 */}
      <div
        ref={boardRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onPointerLeave={endPointer}
        className="relative w-full touch-none overflow-hidden bg-[#F5EEDB]"
        style={{ height: boardHeight, cursor: "grab" }}
      >
        {/* 颗粒纹理 */}
        <div
          className="pointer-events-none absolute inset-0 z-40"
          style={{
            backgroundImage: GRAIN_TEXTURE,
            opacity: 0.22,
            mixBlendMode: "multiply",
          }}
        />
        {/* 做旧晕影 */}
        <div
          className="pointer-events-none absolute inset-0 z-40"
          style={{
            background:
              "radial-gradient(circle at 50% 42%, transparent 55%, rgba(120,88,36,0.2) 100%)",
          }}
        />

        {/* 缩放视图层：底图 / 连线 / 图钉 / 照片整体跟随缩放与平移 */}
        {ready ? (
          <div
            ref={contentRef}
            className="absolute left-0 top-0 origin-top-left"
            style={{
              width: size.width,
              height: size.height,
              transform: `translate3d(${view.tx}px, ${view.ty}px, 0) scale(${view.scale})`,
            }}
          >
            {/* 省级 / 市级 / 区县边界（可点击下钻） */}
            <svg
              className="absolute inset-0 z-0"
              width={size.width}
              height={size.height}
              viewBox={`0 0 ${size.width} ${size.height}`}
            >
              {(geo?.features ?? []).length > 0
                ? (geo?.features ?? []).map((feature, index) =>
                    ringsToPaths(featureRings(feature), project).map((d, sub) => (
                      <path
                        key={`${index}-${sub}`}
                        d={d}
                        data-adcode={feature.properties?.adcode}
                        data-name={feature.properties?.name}
                        fill="rgba(214,197,158,0.42)"
                        stroke="#8a6d3b"
                        strokeOpacity={0.75}
                        strokeWidth={1.1 / view.scale}
                        className="cursor-pointer transition-colors hover:fill-[rgba(185,28,28,0.1)]"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleFeatureClick(feature);
                        }}
                      />
                    )),
                  )
                : geoFailed
                  ? (
                    <rect
                      x={size.width * 0.08}
                      y={size.height * 0.1}
                      width={size.width * 0.84}
                      height={size.height * 0.8}
                      fill="rgba(214,197,158,0.42)"
                      stroke="#b79f6c"
                    />
                  )
                  : null}

              {/* 地名标签（不参与交互，避免遮挡下钻点击） */}
              <g className="pointer-events-none select-none" aria-hidden="true">
                {mapLabels.map((label) => (
                  <text
                    key={label.key}
                    x={label.x}
                    y={label.y}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={10 / view.scale}
                    fill="#8a6d3b"
                    fillOpacity={0.9}
                    stroke="#F5EEDB"
                    strokeWidth={2.6 / view.scale}
                    strokeLinejoin="round"
                    style={{ fontWeight: 500, letterSpacing: "0.04em", paintOrder: "stroke" }}
                  >
                    {label.name}
                  </text>
                ))}
              </g>
            </svg>

            {/* 毛线连线 */}
            <svg
              className="pointer-events-none absolute inset-0 z-20"
              width={size.width}
              height={size.height}
              viewBox={`0 0 ${size.width} ${size.height}`}
            >
              {layout?.photoPoints.map(({ item, x, y }) => {
                const from = nodePointById.get(item.nodeId);
                if (!from) return null;
                const activeThread = hoveredId === item.id;
                return (
                  <path
                    key={item.id}
                    d={threadPath(from.x, from.y, x, y, item.id)}
                    fill="none"
                    stroke={activeThread ? "#dc2626" : "#b91c1c"}
                    strokeWidth={activeThread ? 2.4 : 1.2}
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

            {/* 城市图钉 */}
            {layout?.nodePoints.map(({ node, pos }) => (
              <div
                key={node.id}
                className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2"
                style={{ left: pos.x, top: pos.y }}
              >
                <div className="h-2.5 w-2.5 rounded-full bg-red-600 shadow-[0_0_0_3px_rgba(185,28,28,0.22)]" />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm bg-[#F5EEDB]/85 px-1 text-[9px] font-medium tracking-wide text-red-800">
                  {node.name}
                </span>
              </div>
            ))}

            {/* 拍立得照片 */}
            {layout?.photoPoints.map(({ item, x, y }) => (
              <div
                key={item.id}
                className="absolute"
                style={{
                  left: x,
                  top: y,
                  zIndex: hoveredId === item.id ? 35 : 10,
                  transform: `translate(-50%, -50%) scale(${photoCompensation})`,
                }}
              >
                <PolaroidCard
                  photo={item.photo}
                  city={item.city}
                  count={item.count}
                  rotation={rotationFor(item.id)}
                  hovered={hoveredId === item.id}
                  dimmed={hoveredId !== null && hoveredId !== item.id}
                  onHover={() => setHoveredId(item.id)}
                  onLeave={() => setHoveredId(null)}
                  onOpen={() => handlePhotoClick(item.place)}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[#8a6d3b]">
            正在铺开线索墙…
          </div>
        )}

        {/* 面包屑 + 返回 */}
        <div className="absolute left-3 top-3 z-50 flex items-center gap-1.5">
          {trail.length > 1 ? (
            <button
              type="button"
              onClick={goBackLevel}
              className="rounded-full bg-white/85 px-2 py-1 text-[11px] text-[#6b4f22] shadow-sm backdrop-blur hover:bg-white"
            >
              ← 返回
            </button>
          ) : null}
          <span className="rounded-full bg-white/85 px-2 py-1 text-[11px] text-[#8a6d3b] shadow-sm backdrop-blur">
            {trail.map((entry) => entry.name).join(" / ")}
          </span>
        </div>

        {/* 缩放控件 */}
        <div className="absolute bottom-3 right-3 z-50 flex flex-col overflow-hidden rounded-lg border border-[#d9c9a3] bg-white/85 text-[#6b4f22] shadow-sm backdrop-blur">
          <button
            type="button"
            aria-label="放大"
            onClick={() => zoomAt(size.width / 2, size.height / 2, 1.35)}
            className="h-7 w-7 text-sm leading-none hover:bg-[#f3e9d2]"
          >
            +
          </button>
          <button
            type="button"
            aria-label="缩小"
            onClick={() => zoomAt(size.width / 2, size.height / 2, 1 / 1.35)}
            className="h-7 w-7 border-t border-[#e6d9b8] text-sm leading-none hover:bg-[#f3e9d2]"
          >
            −
          </button>
          <button
            type="button"
            aria-label="复位"
            onClick={resetView}
            className="h-7 w-7 border-t border-[#e6d9b8] text-[10px] leading-none hover:bg-[#f3e9d2]"
          >
            复位
          </button>
        </div>

        {loading ? (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#F5EEDB]/50 text-xs text-[#8a6d3b]">
            正在展开地图…
          </div>
        ) : null}
      </div>
    </div>
  );
}
