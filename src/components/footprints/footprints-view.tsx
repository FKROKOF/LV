"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { TravelMemoryBoard } from "@/components/footprints/travel-memory-board";
import { FootprintSheet } from "@/components/footprints/footprint-sheet";
import { cn } from "@/lib/utils";
import type { FootprintPlace, FootprintRoute } from "@/components/footprints/types";

// ECharts 绝不参与 SSR：浏览器端才加载，避免 setOption during main process 报错
const EchartsFootprintMap = dynamic(
  () =>
    import("@/components/footprints/echarts-footprint-map").then(
      (mod) => mod.EchartsFootprintMap,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[380px] items-center justify-center rounded-xl border border-border/60 bg-[#0B1220] text-sm text-slate-400 sm:h-[440px] xl:h-[520px]">
        正在加载点亮地图…
      </div>
    ),
  },
);

type MapMode = "markers" | "heatmap";

export function FootprintsView({
  places,
  active = true,
  visitedProvinces = [],
  visitedRegions = [],
  plannedRegions = [],
}: {
  places: FootprintPlace[];
  routes: FootprintRoute[];
  stats: { stations: number; distance: number; photos: number };
  active?: boolean;
  /** 服务端聚合的省份打卡统计（来自 CheckIn.province） */
  visitedProvinces?: { name: string; count: number }[];
  /** 省份+市级打卡明细（ECharts 市级下钻用） */
  visitedRegions?: {
    name: string;
    count: number;
    cities: { name: string; count: number }[];
  }[];
  /** 计划中（未出发）行程目的地 */
  plannedRegions?: {
    name: string;
    count: number;
    cities: { name: string; count: number }[];
  }[];
}) {
  const [selected, setSelected] = useState<FootprintPlace | null>(null);
  const [mode, setMode] = useState<MapMode>("markers");
  const close = useCallback(() => setSelected(null), []);

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        {/* 地图视图切换器 */}
        <div className="flex rounded-full border border-border/60 bg-secondary/70 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode("markers")}
            className={cn(
              "rounded-full px-3 py-1 transition-colors",
              mode === "markers"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            点状地图
          </button>
          <button
            type="button"
            onClick={() => setMode("heatmap")}
            className={cn(
              "rounded-full px-3 py-1 transition-colors",
              mode === "heatmap"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            点亮地图
          </button>
        </div>
      </div>

      {mode === "markers" ? (
        <TravelMemoryBoard
          places={places}
          active={active}
          onSelect={setSelected}
        />
      ) : (
        <EchartsFootprintMap
          visitedProvinces={visitedProvinces}
          visitedRegions={visitedRegions}
          plannedRegions={plannedRegions}
        />
      )}

      <FootprintSheet place={selected} onClose={close} />
    </>
  );
}
