"use client";

/* eslint-disable @typescript-eslint/no-explicit-any --
 * MapLibre 的事件对象与图层样式类型较宽泛，这里沿用上游写法，构建期由 tsc 兜底校验。
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Footprints,
  Images,
  LocateFixed,
  MapPin,
  RotateCcw,
} from "lucide-react";
import {
  Map,
  MapControls,
  MapMarker,
  MapRoute,
  MarkerContent,
  useMap,
} from "@/components/ui/map";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  TRANSPORT_META,
  type FootprintPlace,
  type FootprintRoute,
} from "@/components/footprints/types";

// 中国边界 [[lngMin, latMin], [lngMax, latMax]]
const CHINA_BOUNDS: [[number, number], [number, number]] = [
  [73.66, 3.86],
  [135.05, 53.55],
];
const CHINA_CENTER: [number, number] = [104.195, 35.861];
const CHINA_ZOOM = 3.5;
const CHINA_MIN_ZOOM = 3;
const CHINA_MAX_ZOOM = 16;

const ROUTE_COLORS: Record<string, string> = {
  plane: "#38BDF8",
  train: "#34D399",
  car: "#FB923C",
};

// 中国国家边界（DataV，含国界要素），用于绘制「只保留中国」的遮罩
// 走路径参数，避免带 query 的响应被 CDN 按路径复用（会串省）
const CHINA_OUTLINE_URL = "/api/geo/100000";

/** 世界矩形：遮罩的外环，中国边界作为孔洞挖空 */
const WORLD_RING: [number, number][] = [
  [-180, 85],
  [180, 85],
  [180, -85],
  [-180, -85],
  [-180, 85],
];

function signedArea(ring: [number, number][]) {
  let sum = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

/** 把国家边界转成「世界矩形 + 中国孔洞」的 Polygon，用于遮盖其他国家 */
function buildChinaMask(outline: any) {
  const holes: [number, number][][] = [];
  for (const feature of outline?.features ?? []) {
    const geometry = feature?.geometry;
    if (!geometry) continue;
    if (geometry.type === "Polygon") {
      holes.push(geometry.coordinates[0]);
    } else if (geometry.type === "MultiPolygon") {
      geometry.coordinates.forEach((polygon: any) => holes.push(polygon[0]));
    }
  }
  if (holes.length === 0) return null;

  // 外环与孔洞保持相反绕向，确保被 MapLibre 识别成孔洞
  const worldArea = signedArea(WORLD_RING);
  const world =
    worldArea > 0 ? [...WORLD_RING].reverse() : WORLD_RING;
  const normalizedHoles = holes.map((ring) =>
    signedArea(ring) > 0 === worldArea > 0 ? [...ring].reverse() : ring,
  );

  return {
    type: "Feature" as const,
    properties: {},
    geometry: {
      type: "Polygon" as const,
      coordinates: [world, ...normalizedHoles],
    },
  };
}

/** 加载国家边界并绘制「世界被遮住、只剩中国」的遮罩 */
async function applyChinaMask(map: any) {
  if (!map?.addLayer || map.getLayer?.("china-mask")) return;
  try {
    const res = await fetch(CHINA_OUTLINE_URL);
    if (!res.ok) return;
    const outline = await res.json();

    const mask = buildChinaMask(outline);
    if (!mask) return;

    map.addSource("china-mask", { type: "geojson", data: mask });
    // 用底图背景色填充遮罩，视觉上其他国家直接"消失"
    const backgroundLayer = (map.getStyle()?.layers ?? []).find(
      (layer: any) => layer.type === "background",
    );
    const fillColor =
      backgroundLayer?.paint?.["background-color"] ?? "#F4F5F7";
    map.addLayer({
      id: "china-mask",
      type: "fill",
      source: "china-mask",
      paint: { "fill-color": fillColor, "fill-opacity": 1 },
    });

    // 国界线：让中国版图边缘更清晰
    map.addSource("china-outline", { type: "geojson", data: outline });
    map.addLayer({
      id: "china-outline",
      type: "line",
      source: "china-outline",
      paint: { "line-color": "#C9D3DF", "line-width": 1.2 },
    });
  } catch {
    // 遮罩失败不影响地图主功能
  }
}

// Carto Positron — 浅色、干净、标签极少的免费底图（完全无 Key）
// 比 OpenFreeMap bright 更清爽，没有中英文混杂的地名
const MAP_STYLES = {
  light: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
  dark: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
};

function formatDistance(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function computeBounds(
  places: FootprintPlace[],
  routes: FootprintRoute[],
): [[number, number], [number, number]] | null {
  const coords: [number, number][] = [];
  places.forEach((p) => coords.push([p.lng, p.lat]));
  routes.forEach((r) => r.path.forEach((c) => coords.push(c)));
  if (coords.length === 0) return null;

  let minLng = Infinity,
    minLat = Infinity,
    maxLng = -Infinity,
    maxLat = -Infinity;
  for (const [lng, lat] of coords) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  const padLng = (maxLng - minLng) * 0.15 || 1;
  const padLat = (maxLat - minLat) * 0.15 || 1;
  return [
    [Math.max(minLng - padLng, CHINA_BOUNDS[0][0]), Math.max(minLat - padLat, CHINA_BOUNDS[0][1])],
    [Math.min(maxLng + padLng, CHINA_BOUNDS[1][0]), Math.min(maxLat + padLat, CHINA_BOUNDS[1][1])],
  ];
}

function MapReadyDetector({
  onReady,
  onMap,
}: {
  onReady: () => void;
  onMap?: (map: any) => void;
}) {
  const { isLoaded, map } = useMap();
  useEffect(() => {
    if (isLoaded) {
      onReady();
      if (map) {
        // 静默隐藏所有 label 类图层（label/text/street_label 等）
        try {
          const layers = map.getStyle()?.layers ?? [];
          layers.forEach((layer: any) => {
            const id: string = layer.id ?? "";
            if (
              id.includes("label") ||
              id.includes("Label") ||
              id.includes("text") ||
              id.includes("place-label")
            ) {
              try {
                map.setLayoutProperty(id, "visibility", "none");
              } catch {
                // 忽略，可能不是 layout 属性
              }
            }
          });
        } catch {
          // style 可能还没准备好
        }
        onMap?.(map);
      }
    }
  }, [isLoaded, map, onReady, onMap]);
  return null;
}

export function FootprintsMap({
  places,
  routes,
  stats,
  active = true,
  onSelect,
}: {
  places: FootprintPlace[];
  routes: FootprintRoute[];
  stats: { stations: number; distance: number; photos: number };
  active?: boolean;
  onSelect: (place: FootprintPlace) => void;
}) {
  const mapRef = useRef<any>(null);
  const selectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    selectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!active) return;
    const map = mapRef.current;
    if (!map) return;
    const frame = requestAnimationFrame(() => map.resize?.());
    return () => cancelAnimationFrame(frame);
  }, [active]);

  const handleReady = useCallback(() => setReady(true), []);
  const handleMapInit = useCallback((map: any) => {
    // maxBounds 限制中国，禁止拖拽离开
    map.setMaxBounds(CHINA_BOUNDS);
    // 只显示中国：遮住其他国家
    void applyChinaMask(map);
  }, []);

  const handleFitAll = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const bounds = computeBounds(places, routes);
    if (!bounds) {
      map.flyTo({ center: CHINA_CENTER, zoom: 5, duration: 800 });
      return;
    }
    map.fitBounds(bounds, { padding: 64, duration: 1200, maxZoom: 10 });
  }, [places, routes]);

  const handleResetView = useCallback(() => {
    mapRef.current?.flyTo({
      center: CHINA_CENTER,
      zoom: CHINA_ZOOM,
      duration: 800,
    });
  }, []);

  const hasData = places.length > 0 || routes.length > 0;

  const routeMidpoints = useMemo(() => {
    return routes
      .filter((r) => r.path.length >= 2)
      .map((r) => {
        const mid = r.path[Math.floor((r.path.length - 1) / 2)];
        return { route: r, lng: mid[0], lat: mid[1] };
      });
  }, [routes]);

  return (
    <Card className="gradient-frame overflow-hidden border-border/60">
      {/* 数据看板：独立卡片，放在地图上方 */}
      <div className="border-b border-border/50 bg-card/60 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-base">
            拾光地图
            <span className="rounded-full bg-secondary/80 px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
              {places.length} 个足迹点
            </span>
          </CardTitle>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground"
              onClick={handleFitAll}
              disabled={!ready || !hasData}
              aria-label="定位全部"
              title="定位全部"
            >
              <LocateFixed className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground"
              onClick={handleResetView}
              disabled={!ready}
              aria-label="重置视图"
              title="重置视图"
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* 统计条 */}
        <div
          className={cn(
            "mt-3 grid grid-cols-3 gap-2 rounded-2xl border border-border/50 bg-background/80 px-1 py-2 shadow-sm backdrop-blur transition-opacity",
            ready && hasData ? "opacity-100" : "opacity-40",
          )}
        >
          <div className="flex flex-col items-center gap-0.5">
            <span className="flex items-center gap-1 text-[10px] tracking-wide text-muted-foreground">
              <Footprints className="h-3 w-3" />
              总站点
            </span>
            <span className="text-[17px] font-semibold leading-tight tabular-nums">
              {stats.stations}
            </span>
          </div>
          <div className="flex flex-col items-center gap-0.5 border-x border-border/40">
            <span className="text-[10px] tracking-wide text-muted-foreground">
              总里程
            </span>
            <span className="text-[17px] font-semibold leading-tight tabular-nums">
              {formatDistance(stats.distance)}
              <span className="ml-0.5 text-[10px] font-normal text-muted-foreground">
                km
              </span>
            </span>
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <span className="flex items-center gap-1 text-[10px] tracking-wide text-muted-foreground">
              <Images className="h-3 w-3" />
              照片
            </span>
            <span className="text-[17px] font-semibold leading-tight tabular-nums">
              {stats.photos}
            </span>
          </div>
        </div>
      </div>

      <CardContent className="p-4">
        {/* 地图容器：圆角画框 */}
        <div
          className="relative overflow-hidden rounded-2xl border border-border/60 shadow-sm"
          style={{ height: "clamp(320px, 55vh, 520px)" }}
        >
          <Map
            ref={mapRef}
            className="h-full w-full"
            styles={MAP_STYLES}
            center={CHINA_CENTER}
            zoom={CHINA_ZOOM}
            minZoom={CHINA_MIN_ZOOM}
            maxZoom={CHINA_MAX_ZOOM}
            maxBounds={CHINA_BOUNDS}
          >
            <MapReadyDetector onReady={handleReady} onMap={handleMapInit} />

            {/* 路线 */}
            {routes.map((route) => {
              if (route.path.length < 2) return null;
              const color = ROUTE_COLORS[route.transportMode] ?? "#60A5FA";
              return (
                <MapRoute
                  key={route.tripId}
                  coordinates={route.path}
                  color={color}
                  width={3}
                  opacity={0.75}
                  dashArray={[8, 6]}
                />
              );
            })}

            {/* 交通方式 emoji 标签 */}
            {routeMidpoints.map(({ route, lng, lat }) => {
              const meta = TRANSPORT_META[route.transportMode];
              if (!meta) return null;
              return (
                <MapMarker
                  key={`${route.tripId}-label`}
                  longitude={lng}
                  latitude={lat}
                >
                  <MarkerContent>
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-border/60 bg-background/90 text-sm shadow-md backdrop-blur"
                      title={meta.label}
                    >
                      {meta.emoji}
                    </span>
                  </MarkerContent>
                </MapMarker>
              );
            })}

            {/* 足迹点 — MapPin 图标 */}
            {places.map((place) => (
              <MapMarker
                key={place.id}
                longitude={place.lng}
                latitude={place.lat}
                onClick={() => selectRef.current(place)}
              >
                <MarkerContent>
                  <div className="flex h-8 w-8 items-center justify-center">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-2 ring-white">
                      <MapPin className="h-4 w-4" strokeWidth={2.5} />
                    </div>
                  </div>
                </MarkerContent>
              </MapMarker>
            ))}

            <MapControls showZoom showLocate position="bottom-right" />
          </Map>

          {/* 空状态 */}
          {ready && !hasData ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-background/60 text-center">
              <p className="text-sm font-medium text-foreground">
                还没有足迹记录
              </p>
              <p className="text-xs text-muted-foreground">
                导入相册或添加打卡，这里就会亮起来
              </p>
            </div>
          ) : null}

          {/* 底部提示 */}
          {ready && hasData ? (
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full bg-background/80 px-3 py-1 text-[11px] text-muted-foreground backdrop-blur">
              点击标记查看照片 · 支持双指缩放、拖拽
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
