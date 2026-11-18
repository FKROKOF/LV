"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Layers3,
  Loader2,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getAmapJsKey, loadAmap } from "@/lib/amap/loader";

const CITIES = [
  { name: "北京", lng: 116.397428, lat: 39.90923, desc: "天安门广场" },
  { name: "上海", lng: 121.473701, lat: 31.230416, desc: "人民广场" },
  { name: "广州", lng: 113.264385, lat: 23.129112, desc: "珠江新城" },
];

type Status = "loading" | "ready" | "error" | "missing";

function escapeHtml(value: string) {
  return value.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function AmapDemo() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [retryToken, setRetryToken] = useState(0);

  const hasSecurityCode = Boolean(
    process.env.NEXT_PUBLIC_AMAP_SECURITY_CODE?.trim(),
  );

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
          zoom: 5,
          center: [104.2, 35.8],
          viewMode: "2D",
          resizeEnable: true,
        });
        mapRef.current = map;

        const infoWindow = new AMap.InfoWindow({
          offset: new AMap.Pixel(0, -32),
        });

        // 按官方文档加载控件插件
        AMap.plugin(["AMap.Scale", "AMap.ToolBar"], () => {
          map.addControl(new AMap.Scale());
          map.addControl(new AMap.ToolBar());
        });

        CITIES.forEach((city) => {
          const marker = new AMap.Marker({
            position: [city.lng, city.lat],
            title: city.name,
            anchor: "bottom-center",
          });

          marker.on("click", () => {
            infoWindow.setContent(
              `<div style="min-width:160px;padding:2px 4px 4px;font-size:12px;line-height:1.6">
                <p style="margin:0;font-weight:600;font-size:13px">${escapeHtml(city.name)}</p>
                <p style="margin:2px 0 0;color:#6b7280">${escapeHtml(city.desc)}</p>
                <p style="margin:2px 0 0;color:#9ca3af">${city.lng.toFixed(4)}, ${city.lat.toFixed(4)}</p>
              </div>`,
            );
            infoWindow.open(map, marker.getPosition());
          });

          map.add(marker);
        });

        const polyline = new AMap.Polyline({
          path: CITIES.map((city) => [city.lng, city.lat]),
          strokeColor: "#0f8d99",
          strokeWeight: 4,
          strokeOpacity: 0.8,
          showDir: true,
        });
        map.add(polyline);

        map.setFitView(undefined, false, [48, 48, 48, 48]);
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
  }, [retryToken]);

  function focusCity(city: (typeof CITIES)[number]) {
    mapRef.current?.setZoomAndCenter?.(12, [city.lng, city.lat]);
  }

  function resetView() {
    mapRef.current?.setFitView?.(undefined, false, [48, 48, 48, 48]);
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 border-b py-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Layers3 className="h-4 w-4 text-primary" />
          地图预览
          <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-normal text-muted-foreground">
            JS API 2.0
          </span>
        </CardTitle>
        <div className="flex flex-wrap items-center gap-1.5">
          {CITIES.map((city) => (
            <Button
              key={city.name}
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClick={() => focusCity(city)}
              disabled={status !== "ready"}
            >
              {city.name}
            </Button>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={resetView}
            disabled={status !== "ready"}
          >
            重置视图
          </Button>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="relative h-[420px] w-full bg-secondary/50 sm:h-[480px]">
          {status === "missing" ? (
            <div className="absolute inset-0 flex flex-col justify-center gap-4 p-6">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium">还没有配置高德 JS API Key</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    在项目根目录的 <code className="rounded bg-secondary px-1">.env</code>{" "}
                    中填写下面两项，保存后重启 <code className="rounded bg-secondary px-1">npm run dev</code>，刷新本页即可看到地图。
                  </p>
                </div>
              </div>
              <pre className="overflow-x-auto rounded-xl border bg-background p-4 text-xs leading-relaxed text-foreground">
{`NEXT_PUBLIC_AMAP_JS_KEY="你的 Web端(JS API) Key"
NEXT_PUBLIC_AMAP_SECURITY_CODE="你的安全密钥 jscode"`}
              </pre>
              <p className="text-xs text-muted-foreground">
                2021 年 12 月之后申请的 Key 必须配合安全密钥使用。
              </p>
            </div>
          ) : status === "error" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-medium">地图加载失败</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  请检查 Key 是否为 Web 端（JS API）类型、安全密钥是否正确，以及网络是否可访问 webapi.amap.com。
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRetryToken((token) => token + 1)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新加载
              </Button>
            </div>
          ) : (
            <>
              <div ref={containerRef} className="h-full w-full" />
              {status === "loading" ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/80 text-sm text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  正在加载高德地图…
                </div>
              ) : null}
              {status === "ready" ? (
                <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1 text-[11px] text-muted-foreground shadow-sm ring-1 ring-border">
                  <MapPin className="h-3 w-3 text-primary" />
                  点击标记查看信息窗体 · 安全密钥{hasSecurityCode ? "已配置" : "未配置"}
                </div>
              ) : null}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
