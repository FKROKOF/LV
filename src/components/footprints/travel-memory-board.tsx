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

type InverseProjector = (x: number, y: number) => { lng: number; lat: number };

/**
 * createProjection 的逆运算：把基础坐标系里的 x/y 还原成经纬度。
 * 用于「视口中心属于哪个省」的判定（等价于 ECharts 的 convertFromPixel）。
 */
function createInverseProjection(
  width: number,
  height: number,
): InverseProjector {
  const factor = (100 - PAD_PCT * 2) / 100;
  const k = Math.min(
    (width * factor) / (LNG_MAX - LNG_MIN),
    (height * factor) / (MERC_LAT_MAX - MERC_LAT_MIN),
  );
  const offsetX = width / 2 - ((LNG_MIN + LNG_MAX) / 2) * k;
  const offsetY = height / 2 + ((MERC_LAT_MIN + MERC_LAT_MAX) / 2) * k;
  return (x: number, y: number) => ({
    lng: (x - offsetX) / k,
    // mercLat 的逆运算：lat = atan(sinh(y * π/180))
    lat:
      Math.atan(
        Math.sinh(((offsetY - y) / k) * (Math.PI / 180)),
      ) *
      (180 / Math.PI),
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
// 阶段二：放射状散落
// ============================================================

type ScatterAnchor = {
  id: string;
  name: string;
  city: string;
  lng: number;
  lat: number;
  photo: string;
  count: number;
  dimmed: boolean;
  x: number;
  y: number;
};

type ScatterPhoto = {
  id: string;
  name: string;
  cityKey: string;
  photo: string;
  count: number;
  x: number;
  y: number;
  rotation: number;
  dimmed: boolean;
};

type ScatterCity = {
  key: string;
  name: string;
  x: number;
  y: number;
  dimmed: boolean;
};

/**
 * 一城一锚点：同城地点取屏幕坐标均值作为锚点，
 * 照片按 360°/数量 的极角向外推开，并叠加 ±5% 半径抖动。
 * 所有坐标都是「当前屏幕像素」，所以缩放/拖拽后重算即可跟随。
 */
function calculatePhotoPositions(
  anchors: ScatterAnchor[],
  size: { width: number; height: number },
): { cities: ScatterCity[]; photos: ScatterPhoto[] } {
  const groups = new Map<string, ScatterAnchor[]>();
  for (const anchor of anchors) {
    const key = anchor.city || anchor.name;
    const list = groups.get(key);
    if (list) list.push(anchor);
    else groups.set(key, [anchor]);
  }

  const cities: ScatterCity[] = [];
  const photos: ScatterPhoto[] = [];
  // 留出拍立得自身的尺寸，避免贴边被裁掉
  const marginX = 42;
  const marginY = 56;
  // 半径随画幅收缩，窄屏上不会把照片挤出边界
  const maxRadius = Math.max(64, Math.min(size.width, size.height) * 0.24);

  for (const [key, group] of Array.from(groups.entries())) {
    const anchorX = group.reduce((sum, item) => sum + item.x, 0) / group.length;
    const anchorY = group.reduce((sum, item) => sum + item.y, 0) / group.length;

    // 锚点已经移出画板（放大后看别处）就不渲染这一组，避免照片被夹到边缘堆叠
    if (
      anchorX < -120 ||
      anchorX > size.width + 120 ||
      anchorY < -120 ||
      anchorY > size.height + 120
    ) {
      continue;
    }

    cities.push({
      key,
      name: group[0].city || group[0].name,
      x: anchorX,
      y: anchorY,
      dimmed: group.every((item) => item.dimmed),
    });

    // 散落圆心向画板中心收一点，避免角落城市的照片全被裁到边上
    const cx = anchorX + (size.width / 2 - anchorX) * 0.22;
    const cy = anchorY + (size.height / 2 - anchorY) * 0.22;

    const total = group.length;
    // 照片越多推得越远，减少同一圈上的互相遮挡
    const radius = Math.min(104 + Math.min(total, 8) * 10, maxRadius);
    const startAngle = seededUnit(hashSeed(key), 9) * Math.PI * 2;

    group.forEach((item, index) => {
      const angle = startAngle + (Math.PI * 2 * index) / total;
      const jitter = 1 + (seededUnit(hashSeed(item.id), 10) - 0.5) * 0.1; // ±5%
      const distance = radius * jitter;
      photos.push({
        id: item.id,
        name: item.name,
        cityKey: key,
        photo: item.photo,
        count: item.count,
        x: clampRange(
          cx + Math.cos(angle) * distance,
          marginX,
          size.width - marginX,
        ),
        y: clampRange(
          cy + Math.sin(angle) * distance,
          marginY,
          size.height - marginY,
        ),
        rotation: rotationFor(item.id),
        dimmed: item.dimmed,
      });
    });
  }

  // 简单的碰撞松弛：相邻城市（如杭州/嘉兴）的圈子可能交叠，逐帧互相推开
  // 拍立得约 70×89 且有 ±15° 旋转，中心距取 116 才能保证矩形不相交
  const minGap = 116;
  for (let round = 0; round < 120; round += 1) {
    let moved = false;
    for (let i = 0; i < photos.length; i += 1) {
      for (let j = i + 1; j < photos.length; j += 1) {
        const a = photos[i];
        const b = photos[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist >= minGap) continue;
        const push = (minGap - dist) / 2 + 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        moved = true;
      }
    }
    for (const photo of photos) {
      photo.x = clampRange(photo.x, marginX, size.width - marginX);
      photo.y = clampRange(photo.y, marginY, size.height - marginY);
    }
    if (!moved) break;
  }

  return { cities, photos };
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
    city: "哈尔滨市",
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
    city: "杭州市",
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
    city: "重庆市",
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
    city: "广州市",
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

/** 射线法判断经纬度点是否落在环内（用于下钻后过滤照片） */
function pointInRing(lng: number, lat: number, ring: GeoJsonRing): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi || Number.EPSILON) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/** 点是否落在任一环内（MultiPolygon 展平后逐个判断） */
function pointInRings(lng: number, lat: number, rings: GeoJsonRing[]): boolean {
  return rings.some((ring) => pointInRing(lng, lat, ring));
}

/** 把 GeoJSON 环转成 SVG path（同一套投影，保证与节点对齐） */function ringsToPaths(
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
/**
 * 拍立得卡片：白色粗边框 + 底部留白写地名（楷体）+ 轻量投影。
 * 尺寸刻意压缩，保证散落时不互相压住。
 */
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
      className="relative cursor-pointer rounded-[3px] bg-white p-[7px] pb-[26px] shadow-[0_8px_18px_rgba(74,52,20,0.24)] outline-none transition-shadow duration-200 hover:shadow-[0_16px_30px_rgba(74,52,20,0.32)] focus-visible:ring-2 focus-visible:ring-red-400"
    >
      <CheckInPhoto
        photo={photo}
        alt={city}
        className="h-[56px] w-[56px] object-cover"
      />
      {count > 1 ? (
        <span className="absolute right-1 top-1 rounded-full bg-black/55 px-1 py-[1px] text-[7px] leading-none text-white">
          {count}张
        </span>
      ) : null}
      <p
        className="absolute inset-x-1 bottom-1.5 truncate text-center text-[10px] leading-4 tracking-[0.06em] text-stone-600"
        style={{ fontFamily: "KaiTi, STKaiti, 'Kaiti SC', '楷体', serif" }}
      >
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
  /** 全国底图始终保留，下钻时作为背景叠加省市边界，而不是整张图被替换 */
  const [baseGeo, setBaseGeo] = useState<ChinaOutline | null>(null);
  const [geoFailed, setGeoFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<ViewState>({ scale: 1, tx: 0, ty: 0 });
  const [trail, setTrail] = useState<LevelEntry[]>([
    { code: "100000", name: "全国" },
  ]);
  /** 当前下钻区域的边界环；全国视图为 null，不做过期过滤 */
  const [regionRings, setRegionRings] = useState<GeoJsonRing[] | null>(null);

  const historyRef = useRef<
    {
      geo: ChinaOutline | null;
      view: ViewState;
      trail: LevelEntry[];
      regionRings: GeoJsonRing[] | null;
    }[]
  >([]);
  const viewRef = useRef(view);
  /** 手势期间只命令式改 transform，50ms 节流后才提交 state，避免每帧重渲染 300+ 条边界 */
  const commitTimerRef = useRef<number | null>(null);
  const scheduleCommit = useCallback(() => {
    if (commitTimerRef.current !== null) return;
    commitTimerRef.current = window.setTimeout(() => {
      commitTimerRef.current = null;
      setView(viewRef.current);
    }, 50);
  }, []);
  const applyView = useCallback(
    (next: ViewState) => {
      viewRef.current = next;
      const el = contentRef.current;
      if (el) {
        el.style.transform = `translate3d(${next.tx}px, ${next.ty}px, 0) scale(${next.scale})`;
      }
      scheduleCommit();
    },
    [scheduleCommit],
  );
  useEffect(
    () => () => {
      if (commitTimerRef.current !== null) {
        window.clearTimeout(commitTimerRef.current);
      }
    },
    [],
  );

  /** 自动下钻：返回上一级后抑制一次，避免立刻被同一缩放值再次触发 */
  const suppressAutoDrillRef = useRef(false);
  /** 当前层级的适配缩放，用于判断「缩得足够小」时自动退回上一级 */
  const levelFitScaleRef = useRef(1);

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
      if (data) {
        setGeo(data);
        setBaseGeo(data);
      } else setGeoFailed(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const source = places && places.length > 0 ? places : MOCK_PLACES;
  const usingMock = !(places && places.length > 0);

  // 下钻到省市后，照片墙只保留该区域内的地点，跟随当前地图层级
  const visibleSource = useMemo(() => {
    if (!regionRings) return source;
    return source.filter((place) =>
      pointInRings(place.lng, place.lat, regionRings),
    );
  }, [source, regionRings]);

  // ---------------- 阶段二：一城一锚点 + 照片散落数据 ----------------
  // 一个地点只出一张拍立得（多图取封面）；下钻时本省正常显示，外省淡出
  const photoItems = useMemo(() => {
    const inRegion = (place: FootprintPlace) =>
      !regionRings || pointInRings(place.lng, place.lat, regionRings);

    const withPhoto = source.filter((place) => place.photoKeys.length > 0);
    const active = withPhoto.filter(inRegion);
    const capped = isNarrow ? active.slice(0, maxOnMobile) : active;

    const toItem = (place: FootprintPlace, dimmed: boolean) => ({
      id: place.id,
      place,
      photo: place.photoKeys[0],
      count: place.photoKeys.length,
      dimmed,
    });

    // 桌面端保留下钻区域外的照片，按 0.1 透明度淡出
    const faded =
      !isNarrow && regionRings
        ? withPhoto.filter((place) => !inRegion(place))
        : [];

    return [
      ...capped.map((place) => toItem(place, false)),
      ...faded.map((place) => toItem(place, true)),
    ];
  }, [source, regionRings, isNarrow, maxOnMobile]);

  const nodes = useMemo(() => {
    const seen = new Map<string, FootprintPlace>();
    photoItems.forEach((item) => {
      if (!item.dimmed) seen.set(item.place.id, item.place);
    });
    return Array.from(seen.values());
  }, [photoItems]);

  // 实际照片总数（一个地点可能有多张，但只出一张封面）
  const totalPhotos = useMemo(
    () => visibleSource.reduce((sum, place) => sum + place.photoKeys.length, 0),
    [visibleSource],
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

  // ---------------- 阶段一：实时坐标转换（等价于 ECharts convertToPixel） ----------------
  /** 屏幕像素 = 基础坐标 × 缩放 + 平移，与内容层 CSS transform 完全一致 */
  const toScreenPoint = useCallback(
    (lng: number, lat: number) => {
      const base = project(lng, lat);
      return {
        x: base.x * view.scale + view.tx,
        y: base.y * view.scale + view.ty,
      };
    },
    [project, view],
  );

  /** 所有打卡锚点的屏幕像素坐标；阶段二的放射状散落算法直接读取 */
  const [screenAnchors, setScreenAnchors] = useState<ScatterAnchor[]>([]);
  const anchorLogRef = useRef<{ scale: number; x: number; y: number } | null>(
    null,
  );

  // 缩放 / 拖拽是高频操作：50ms 防抖后再换算坐标并写入 State
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      const anchors = photoItems.map((item) => ({
        id: item.id,
        name: item.place.name,
        city: item.place.city?.trim() || item.place.name,
        lng: item.place.lng,
        lat: item.place.lat,
        photo: item.photo,
        count: item.count,
        dimmed: item.dimmed,
        ...toScreenPoint(item.place.lng, item.place.lat),
      }));
      setScreenAnchors(anchors);

      // 固定参考点（北京）：打印缩放前后的像素坐标，便于核对换算是否准确
      const sample = toScreenPoint(116.404, 39.915);
      const previous = anchorLogRef.current;
      if (process.env.NODE_ENV !== "production") {
        console.log(
          `[线索墙] convertToPixel(116.404, 39.915) 北京：` +
            `scale ${previous ? previous.scale.toFixed(2) : "初始"} → ${view.scale.toFixed(2)}，` +
            `屏幕坐标 ${previous ? `(${previous.x.toFixed(1)}, ${previous.y.toFixed(1)})` : "—"} → ` +
            `(${sample.x.toFixed(1)}, ${sample.y.toFixed(1)})`,
        );
      }
      anchorLogRef.current = { scale: view.scale, x: sample.x, y: sample.y };
    }, 50);
    return () => window.clearTimeout(timer);
  }, [ready, photoItems, view, toScreenPoint]);

  // 放射状散落：一城一锚点，照片按极角推向外侧
  const { cities: cityAnchors, photos: scatterPhotos } = useMemo(
    () => calculatePhotoPositions(screenAnchors, size),
    [screenAnchors, size],
  );
  const photoItemById = useMemo(
    () => new Map(photoItems.map((item) => [item.id, item])),
    [photoItems],
  );
  const cityAnchorByKey = useMemo(
    () => new Map(cityAnchors.map((city) => [city.key, city])),
    [cityAnchors],
  );

  // ---------------- 缩放 / 拖拽 ----------------
  const zoomAt = useCallback(
    (cx: number, cy: number, factor: number) => {
      const prev = viewRef.current;
      const nextScale = Math.min(14, Math.max(0.9, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      applyView({
        scale: nextScale,
        tx: cx - (cx - prev.tx) * ratio,
        ty: cy - (cy - prev.ty) * ratio,
      });
    },
    [applyView],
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
      applyView({
        scale: viewRef.current.scale,
        tx: drag.originX + dx,
        ty: drag.originY + dy,
      });
    },
    [zoomAt, applyView],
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
        regionRings,
      });
      setGeo(next);
      setTrail((prev) => [...prev, { code: String(code), name }]);
      // 照片墙跟随下钻：只保留落在该行政区域内的地点
      const rings = featureRings(feature);
      setRegionRings(rings.length > 0 ? rings : null);

      if (bounds) {
        const w = Math.max(1, bounds.maxX - bounds.minX);
        const h = Math.max(1, bounds.maxY - bounds.minY);
        const nextScale = Math.min(
          14,
          // 只占约 7 成画幅，四周保留全国底图，避免看起来像一张独立的省图
          Math.max(1, Math.min((size.width * 0.7) / w, (size.height * 0.7) / h)),
        );
        const centerX = (bounds.minX + bounds.maxX) / 2;
        const centerY = (bounds.minY + bounds.maxY) / 2;
        levelFitScaleRef.current = nextScale;
        applyView({
          scale: nextScale,
          tx: size.width / 2 - centerX * nextScale,
          ty: size.height / 2 - centerY * nextScale,
        });
      }
    },
    [geo, project, size, trail, regionRings, applyView],
  );

  const goBackLevel = useCallback(() => {
    const previous = historyRef.current.pop();
    if (!previous) return;
    setGeo(previous.geo);
    applyView(previous.view);
    setTrail(previous.trail);
    setRegionRings(previous.regionRings);
    levelFitScaleRef.current = 1;
    suppressAutoDrillRef.current = true;
  }, [applyView]);

  const resetView = useCallback(() => {
    historyRef.current = [];
    setTrail([{ code: "100000", name: "全国" }]);
    applyView({ scale: 1, tx: 0, ty: 0 });
    setRegionRings(null);
    levelFitScaleRef.current = 1;
    suppressAutoDrillRef.current = true;
    // 复位时同步回到全国边界，避免停留在已下钻的省市图上
    void fetchGeo("100000").then((data) => {
      if (data) {
        setGeo(data);
        setBaseGeo(data);
      }
    });
  }, [applyView]);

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

  // ---------------- 阶段一：缩放下钻 / 缩回 ----------------
  useEffect(() => {
    if (!ready || loading) return;
    const timer = window.setTimeout(() => {
      const { scale, tx, ty } = view;

      // 缩得足够小：从省市退回上一级
      if (trail.length > 1 && scale <= levelFitScaleRef.current * 0.5) {
        goBackLevel();
        return;
      }

      // 只有全国层级、且缩放超过阈值时才自动下钻
      if (trail.length !== 1 || scale < 3.5) {
        if (scale < 3) suppressAutoDrillRef.current = false;
        return;
      }
      if (suppressAutoDrillRef.current) return;

      // 视口中心反算经纬度，找到所在省份（等价于 convertFromPixel）
      const unproject = createInverseProjection(size.width, size.height);
      const center = unproject(
        (size.width / 2 - tx) / scale,
        (size.height / 2 - ty) / scale,
      );
      const target = (geo?.features ?? []).find((feature) => {
        const rings = featureRings(feature);
        return rings.length > 0 && pointInRings(center.lng, center.lat, rings);
      });
      if (!target?.properties?.adcode) return;

      suppressAutoDrillRef.current = true;
      setLoading(true);
      drillInto(target).finally(() => setLoading(false));
    }, 260);
    return () => window.clearTimeout(timer);
  }, [
    ready,
    loading,
    view,
    trail.length,
    geo,
    size,
    drillInto,
    goBackLevel,
  ]);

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
            data-anchor-count={screenAnchors.length}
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
              {/* 全国底图：下钻后仍保留，作为背景衬托当前省市边界 */}
              {trail.length > 1 && baseGeo
                ? (baseGeo.features ?? []).map((feature, index) =>
                    ringsToPaths(featureRings(feature), project).map((d, sub) => (
                      <path
                        key={`base-${index}-${sub}`}
                        d={d}
                        fill="rgba(214,197,158,0.16)"
                        stroke="#8a6d3b"
                        strokeOpacity={0.38}
                        strokeWidth={0.9 / view.scale}
                        className="pointer-events-none"
                      />
                    )),
                  )
                : null}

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
          </div>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-[#8a6d3b]">
            正在铺开线索墙…
          </div>
        )}

        {/* 照片 / 图钉 / 毛线：屏幕坐标层，随缩放实时重排，不随底图缩放 */}
        {ready ? (
          <div className="pointer-events-none absolute inset-0 z-[45]">
            {/* 一拖多毛线：城市锚点 → 散落照片 */}
            <svg
              className="absolute inset-0"
              width={size.width}
              height={size.height}
              viewBox={`0 0 ${size.width} ${size.height}`}
            >
              {scatterPhotos.map((photo) => {
                const city = cityAnchorByKey.get(photo.cityKey);
                if (!city) return null;
                const isActive = hoveredId === photo.id;
                const othersFaded = hoveredId !== null && !isActive;
                return (
                  <path
                    key={`thread-${photo.id}`}
                    data-thread-id={photo.id}
                    d={threadPath(city.x, city.y, photo.x, photo.y, photo.id)}
                    fill="none"
                    stroke={isActive ? "#dc2626" : "#b91c1c"}
                    strokeWidth={isActive ? 2.6 : 1.2}
                    strokeDasharray={isActive ? undefined : "4 2"}
                    style={{
                      opacity: photo.dimmed
                        ? 0.08
                        : othersFaded
                          ? 0.14
                          : 0.85,
                      filter: isActive
                        ? "drop-shadow(0 0 7px rgba(220,38,38,0.85))"
                        : "none",
                      transition: "opacity 180ms ease, stroke-width 180ms ease",
                    }}
                  />
                );
              })}
            </svg>

            {/* 城市图钉（同城共用一个锚点） */}
            {cityAnchors.map((city) => (
              <div
                key={`city-${city.key}`}
                data-city={city.key}
                className="absolute -translate-x-1/2 -translate-y-1/2 transition-opacity duration-300"
                style={{
                  left: city.x,
                  top: city.y,
                  opacity: city.dimmed ? 0.1 : 1,
                }}
              >
                <div className="h-2.5 w-2.5 rounded-full bg-red-600 shadow-[0_0_0_3px_rgba(185,28,28,0.22)]" />
                <span className="absolute left-3 top-1/2 -translate-y-1/2 whitespace-nowrap rounded-sm bg-[#F5EEDB]/85 px-1 text-[9px] font-medium tracking-wide text-red-800">
                  {city.name}
                </span>
              </div>
            ))}

            {/* 拍立得照片 */}
            {scatterPhotos.map((photo) => {
              const item = photoItemById.get(photo.id);
              if (!item) return null;
              return (
                <div
                  key={`photo-${photo.id}`}
                  data-photo-id={photo.id}
                  className="absolute -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-200 ease-out will-change-[left,top]"
                  style={{
                    left: photo.x,
                    top: photo.y,
                    zIndex: hoveredId === photo.id ? 20 : 10,
                    opacity: photo.dimmed ? 0.1 : 1,
                    pointerEvents: photo.dimmed ? "none" : "auto",
                  }}
                >
                  <PolaroidCard
                    photo={photo.photo}
                    city={photo.name}
                    count={photo.count}
                    rotation={photo.rotation}
                    hovered={hoveredId === photo.id}
                    dimmed={hoveredId !== null && hoveredId !== photo.id}
                    onHover={() => setHoveredId(photo.id)}
                    onLeave={() => setHoveredId(null)}
                    onOpen={() => handlePhotoClick(item.place)}
                  />
                </div>
              );
            })}
          </div>
        ) : null}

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

        {!loading && regionRings && nodes.length === 0 ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-12 z-50 flex justify-center">
            <span className="rounded-full bg-white/85 px-3 py-1 text-[11px] text-[#8a6d3b] shadow-sm backdrop-blur">
              {trail[trail.length - 1]?.name ?? "该区域"}还没有照片，点「返回」看看其他足迹
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
