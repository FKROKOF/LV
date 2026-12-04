"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, MapPin, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildNavUrl } from "@/lib/navigation";
import { isNativeApp, openExternalUrl } from "@/lib/open-external";

export type MapPlace = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  address?: string | null;
  notes?: string | null;
  category: string;
};

export type MapRoute = {
  points: [number, number][];
  distance: number;
  duration: number;
};

type MapStatus = "loading" | "ready" | "error" | "unconfigured";

const CATEGORY_COLOR: Record<string, string> = {
  attraction: "bg-blue-600",
  food: "bg-orange-500",
  transport: "bg-emerald-600",
  hotel: "bg-violet-600",
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildInfoHtml(place: MapPlace, destination?: string) {
  const address = place.address ? `<p style="color:#6b7280;margin:4px 0 0">${escapeHtml(place.address)}</p>` : "";
  const notes = place.notes ? `<p style="color:#6b7280;margin:4px 0 0">${escapeHtml(place.notes)}</p>` : "";
  const city = destination?.trim();
  const ticketLink = city
    ? `<a href="/footprints?view=tickets&city=${encodeURIComponent(city)}" target="_self" style="display:inline-flex;align-items:center;gap:4px;margin-top:8px;padding:4px 10px;border-radius:999px;background:#2f7fdf;color:#fff;font-size:11px;font-weight:600;line-height:1.4;text-decoration:none">🎫 查看城市票根</a>`
    : "";
  return `<div style="max-width:220px;padding:2px 2px 4px;font-size:12px;line-height:1.5">
    <p style="font-weight:600;margin:0">${escapeHtml(place.name)}</p>
    ${address}${notes}
    ${ticketLink}
  </div>`;
}

export function AmapMap({
  places,
  activePlaceId,
  route,
  destination,
  fallbackPlaces,
  center,
}: {
  places: MapPlace[];
  activePlaceId: string | null;
  route: MapRoute | null;
  destination: string;
  fallbackPlaces: { name: string; address?: string | null }[];
  center?: { lng: number; lat: number } | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const infoRef = useRef<any>(null);
  const markersRef = useRef<Map<string, any>>(new Map());
  const polylineRef = useRef<any>(null);
  const [status, setStatus] = useState<MapStatus>("loading");
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const markers = markersRef.current;
    setStatus("loading");

    import("@/lib/amap/loader")
      .then(({ loadAmap }) => loadAmap())
      .then((AMap) => {
        if (cancelled || !containerRef.current || mapRef.current) return;
        const map = new AMap.Map(containerRef.current, {
          zoom: 12,
          viewMode: "2D",
          resizeEnable: true,
        });
        mapRef.current = map;
        infoRef.current = new AMap.InfoWindow({ offset: new AMap.Pixel(0, -30) });
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setStatus(
          error instanceof Error && error.message === "AMAP_JS_KEY_MISSING"
            ? "unconfigured"
            : "error",
        );
      });

    return () => {
      cancelled = true;
      mapRef.current?.destroy?.();
      mapRef.current = null;
      markers.clear();
      polylineRef.current = null;
    };
  }, [retryToken]);

  // 同步 marker
  useEffect(() => {
    const AMap = (window as unknown as { AMap?: any }).AMap;
    const map = mapRef.current;
    if (status !== "ready" || !AMap || !map) return;

    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current.clear();

    places.forEach((place, index) => {
      const color = CATEGORY_COLOR[place.category] ?? "bg-slate-600";
      const marker = new AMap.Marker({
        position: [place.lng, place.lat],
        title: place.name,
        anchor: "bottom-center",
        zIndex: 10,
        content: `<div class="flex h-7 w-7 items-center justify-center rounded-full ${color} text-xs font-semibold text-white shadow-md ring-2 ring-white">${index + 1}</div>`,
      });

      marker.on("click", () => {
        infoRef.current?.setContent(buildInfoHtml(place, destination));
        infoRef.current?.open(map, [place.lng, place.lat]);
      });

      marker.setMap(map);
      markersRef.current.set(place.id, marker);
    });

    if (places.length > 0) {
      map.setFitView(
        Array.from(markersRef.current.values()),
        false,
        [60, 60, 60, 60],
      );
    }
  }, [destination, places, status]);

  // 没有任何 marker 时，用目的地的中心点定位
  useEffect(() => {
    const map = mapRef.current;
    if (status !== "ready" || !map || !center || places.length > 0) return;
    map.setZoomAndCenter(11, [center.lng, center.lat]);
  }, [center, places.length, status]);

  // 定位到当前点击的地点
  useEffect(() => {
    const map = mapRef.current;
    if (status !== "ready" || !activePlaceId || !map) return;

    const place = places.find((item) => item.id === activePlaceId);
    if (!place) return;

    map.setZoomAndCenter(16, [place.lng, place.lat]);
    infoRef.current?.setContent(buildInfoHtml(place, destination));
    infoRef.current?.open(map, [place.lng, place.lat]);
  }, [activePlaceId, destination, places, status]);

  // 绘制当日路线
  useEffect(() => {
    const AMap = (window as unknown as { AMap?: any }).AMap;
    const map = mapRef.current;
    if (status !== "ready" || !AMap || !map) return;

    polylineRef.current?.setMap(null);
    polylineRef.current = null;

    if (!route || route.points.length === 0) return;

    const polyline = new AMap.Polyline({
      path: route.points,
      strokeColor: "#2563eb",
      strokeWeight: 5,
      strokeOpacity: 0.85,
      lineJoin: "round",
      showDir: true,
      zIndex: 20,
    });
    polyline.setMap(map);
    polylineRef.current = polyline;
    map.setFitView([polyline], false, [60, 60, 60, 60]);
  }, [route, status]);

  if (status === "unconfigured" || status === "error") {
    return (
      <div className="flex h-full min-h-[320px] flex-col overflow-auto rounded-2xl border border-dashed bg-background p-5">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <AlertTriangle className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-medium">
              {status === "unconfigured"
                ? "地图服务暂未开启，已降级为文字地址"
                : "地图加载失败，已降级为文字地址"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {status === "unconfigured"
                ? "应用内地图由平台统一提供，开启后自动恢复；期间可直接「去导航」跳转高德查看。"
                : "请检查网络是否可访问 webapi.amap.com，稍后重试；期间可直接「去导航」跳转高德查看。"}
            </p>
            {status === "error" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => setRetryToken((token) => token + 1)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新加载地图
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-5">
          <p className="text-xs font-medium text-muted-foreground">
            {destination} · 行程地点
          </p>
          <ul className="mt-2 space-y-2">
            {fallbackPlaces.length === 0 ? (
              <li className="text-sm text-muted-foreground">
                点击左侧地点后会在这里显示地址
              </li>
            ) : (
              fallbackPlaces.map((place, index) => {
                const navUrl = buildNavUrl("amap", {
                  name: place.name,
                  city: destination,
                });
                return (
                <li
                  key={`${place.name}-${index}`}
                  className="flex items-start justify-between gap-3 text-sm"
                >
                  <span className="flex min-w-0 gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="font-medium">{place.name}</span>
                      {place.address ? (
                        <span className="block text-xs text-muted-foreground">
                          {place.address}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <a
                    href={navUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(event) => {
                      if (!isNativeApp()) return;
                      event.preventDefault();
                      openExternalUrl(navUrl);
                    }}
                    className="mt-0.5 shrink-0 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-700 transition-colors hover:bg-sky-100"
                  >
                    去导航
                  </a>
                </li>
                );
              })
            )}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-[320px] overflow-hidden rounded-2xl border bg-muted">
      <div ref={containerRef} className="h-full w-full" />
      {status === "loading" ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/80 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          正在加载高德地图…
        </div>
      ) : null}
    </div>
  );
}
