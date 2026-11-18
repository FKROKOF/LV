"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Footprints,
  Images,
  Loader2,
  LocateFixed,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { getAmapJsKey, loadAmap } from "@/lib/amap/loader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  TRANSPORT_META,
  type FootprintPlace,
  type FootprintRoute,
} from "@/components/footprints/types";

type Status = "loading" | "ready" | "error" | "missing";

const CHINA_CENTER: [number, number] = [104.2, 35.8];
const CHINA_ZOOM = 4;

const ROUTE_COLORS: Record<string, string> = {
  plane: "#818CF8",
  train: "#34D399",
  car: "#FBBF24",
};

function formatDistance(value: number) {
  if (!Number.isFinite(value) || value <= 0) return "0";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function FootprintsMap({
  places,
  routes,
  stats,
  onSelect,
}: {
  places: FootprintPlace[];
  routes: FootprintRoute[];
  stats: { stations: number; distance: number; photos: number };
  onSelect: (place: FootprintPlace) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const selectRef = useRef(onSelect);
  const [status, setStatus] = useState<Status>("loading");
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    selectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!getAmapJsKey()) {
      setStatus("missing");
      return;
    }

    let cancelled = false;
    setStatus("loading");

    loadAmap()
      .then((AMap) => {
        if (cancelled || !containerRef.current || mapRef.current) return;

        const map = new AMap.Map(containerRef.current, {
          zoom: CHINA_ZOOM,
          center: CHINA_CENTER,
          viewMode: "2D",
          resizeEnable: true,
          dragEnable: true,
          zoomEnable: true,
          doubleClickZoom: true,
          mapStyle: "amap://styles/dark",
        });
        mapRef.current = map;

        AMap.plugin(["AMap.Scale", "AMap.ToolBar"], () => {
          map.addControl(new AMap.Scale({ position: "LB" }));
          map.addControl(new AMap.ToolBar({ position: "RB" }));
        });

        routes.forEach((route) => {
          if (route.path.length < 2) return;
          const color = ROUTE_COLORS[route.transportMode] ?? "#60A5FA";

          const polyline = new AMap.Polyline({
            path: route.path,
            strokeColor: color,
            strokeWeight: 3,
            strokeOpacity: 0.65,
            strokeStyle: "dashed",
            lineJoin: "round",
            zIndex: 60,
          });
          map.add(polyline);

          const transport = TRANSPORT_META[route.transportMode];
          if (transport) {
            const middle =
              route.path[Math.floor((route.path.length - 1) / 2)];
            const label = new AMap.Marker({
              position: middle,
              anchor: "center",
              clickable: false,
              zIndex: 110,
              content: `<div class="fp-transport" title="${transport.label}">${transport.emoji}</div>`,
            });
            map.add(label);
          }
        });

        places.forEach((place) => {
          const marker = new AMap.Marker({
            position: [place.lng, place.lat],
            anchor: "center",
            title: place.name,
            zIndex: 120,
            content: `<div class="fp-marker"><span class="fp-marker__ring"></span><span class="fp-marker__dot"></span></div>`,
          });

          marker.on("click", () => {
            selectRef.current(place);
          });

          map.add(marker);
        });

        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });

    return () => {
      cancelled = true;
      mapRef.current?.destroy?.();
      mapRef.current = null;
    };
    // places/routes 在服务端渲染后保持稳定，仅在重试时重建地图
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryToken]);

  function fitAll() {
    mapRef.current?.setFitView?.(undefined, false, [64, 64, 64, 64]);
  }

  function resetView() {
    mapRef.current?.setZoomAndCenter?.(CHINA_ZOOM, CHINA_CENTER);
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b py-4">
        <CardTitle className="flex items-center gap-2 text-base">
          足迹地图
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
            {places.length} 个足迹点
          </span>
        </CardTitle>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={fitAll}
            disabled={status !== "ready" || places.length === 0}
          >
            <LocateFixed className="h-3.5 w-3.5" />
            定位全部
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={resetView}
            disabled={status !== "ready"}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重置视图
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="relative h-[380px] w-full bg-[#0B1220] sm:h-[440px] xl:h-[520px]">
          {status === "missing" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-medium text-slate-100">
                  还没有配置高德 JS API Key
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  在 <code className="rounded bg-white/10 px-1">.env</code> 中填写{" "}
                  <code className="rounded bg-white/10 px-1">NEXT_PUBLIC_AMAP_JS_KEY</code> 与{" "}
                  <code className="rounded bg-white/10 px-1">NEXT_PUBLIC_AMAP_SECURITY_CODE</code>
                  ，重启后即可看到足迹地图。
                </p>
              </div>
            </div>
          ) : status === "error" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-medium text-slate-100">地图加载失败</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  请检查 Key 是否为 Web 端（JS API）类型、安全密钥是否正确，以及网络是否可访问 webapi.amap.com。
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-white/20 bg-transparent text-slate-200 hover:bg-white/10 hover:text-white"
                onClick={() => setRetryToken((token) => token + 1)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新加载
              </Button>
            </div>
          ) : (
            <>
              <div ref={containerRef} className="h-full w-full" />

              {status === "ready" ? (
                <div className="pointer-events-none absolute inset-x-3 top-3 z-10 sm:inset-x-4 sm:top-4">
                  <div className="pointer-events-auto flex w-full max-w-md items-center rounded-2xl border border-white/10 bg-[#0B1220]/80 px-2 py-2.5 text-white shadow-xl backdrop-blur-md">
                    <div className="flex flex-1 flex-col items-center gap-0.5 px-2">
                      <span className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Footprints className="h-3 w-3" />
                        总站点
                      </span>
                      <span className="text-lg font-semibold leading-tight tabular-nums">
                        {stats.stations}
                      </span>
                    </div>
                    <span className="h-8 w-px bg-white/10" />
                    <div className="flex flex-1 flex-col items-center gap-0.5 px-2">
                      <span className="text-[11px] text-slate-400">总里程</span>
                      <span className="text-lg font-semibold leading-tight tabular-nums">
                        {formatDistance(stats.distance)}
                        <span className="ml-0.5 text-[10px] font-normal text-slate-400">
                          km
                        </span>
                      </span>
                    </div>
                    <span className="h-8 w-px bg-white/10" />
                    <div className="flex flex-1 flex-col items-center gap-0.5 px-2">
                      <span className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Images className="h-3 w-3" />
                        照片
                      </span>
                      <span className="text-lg font-semibold leading-tight tabular-nums">
                        {stats.photos}
                      </span>
                    </div>
                  </div>
                </div>
              ) : null}

              {status === "loading" ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0B1220]/90 text-sm text-slate-400">
                  <Loader2 className="h-5 w-5 animate-spin text-amber-300" />
                  正在加载高德地图…
                </div>
              ) : null}
              {status === "ready" && places.length === 0 ? (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#0B1220]/70 text-center">
                  <p className="text-sm font-medium text-slate-100">
                    还没有足迹记录
                  </p>
                  <p className="text-xs text-slate-400">
                    导入相册或添加打卡，这里就会亮起来
                  </p>
                </div>
              ) : null}
              {status === "ready" && places.length > 0 ? (
                <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full bg-[#0B1220]/75 px-3 py-1 text-[11px] text-slate-300 backdrop-blur">
                  点击光点查看照片与心得 · 支持双指缩放、拖拽
                </div>
              ) : null}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
