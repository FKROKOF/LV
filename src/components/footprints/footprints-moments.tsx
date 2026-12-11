"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Map as MapIcon, Ticket } from "lucide-react";
import { cn } from "@/lib/utils";
import { FootprintsView } from "@/components/footprints/footprints-view";
import { FootprintProgress } from "@/components/footprints/footprint-progress";
import { PhotoWall, type GalleryCheckIn } from "@/components/footprints/photo-wall";
import { TicketsBrowser } from "@/components/tickets/tickets-browser";
import type {
  FootprintPlace,
  FootprintRoute,
} from "@/components/footprints/types";
import type {
  PassportCity,
  PassportProfile,
  TicketView,
} from "@/components/tickets/types";

export type MomentsView = "map" | "tickets" | "gallery";

type Tally = { label: string; count: number };

const VIEW_OPTIONS: { id: MomentsView; label: string; icon: typeof MapIcon }[] = [
  { id: "map", label: "地图", icon: MapIcon },
  { id: "tickets", label: "票根", icon: Ticket },
  { id: "gallery", label: "照片墙", icon: Camera },
];

const VIEW_URLS: Record<MomentsView, string> = {
  map: "/footprints",
  tickets: "/footprints?view=tickets",
  gallery: "/footprints?view=gallery",
};

/**
 * 拾光三视图：地图 / 票根 / 照片墙共用一次服务端数据，切换只做客户端显隐。
 * 每个面板首次出现后保持挂载，避免高德地图重复初始化。
 */
export function FootprintsMoments({
  initialView,
  city,
  places,
  routes,
  stats,
  progress,
  visitedRegions = [],
  plannedRegions = [],
  tickets,
  gallery,
  passport,
  passportCities,
}: {
  initialView: MomentsView;
  city?: string;
  places: FootprintPlace[];
  routes: FootprintRoute[];
  stats: { stations: number; distance: number; photos: number };
  progress: {
    total: number;
    provinces: Tally[];
    countries: Tally[];
    years: Tally[];
  };
  /** 省份+市级打卡明细 [{ name, count, cities: [{ name, count }] }] */
  visitedRegions?: {
    name: string;
    count: number;
    cities: { name: string; count: number }[];
  }[];
  /** 计划中（未出发）行程的目的地，地图上用绿色单独标注 */
  plannedRegions?: {
    name: string;
    count: number;
    cities: { name: string; count: number }[];
  }[];
  tickets: TicketView[];
  gallery: GalleryCheckIn[];
  passport: PassportProfile;
  passportCities: PassportCity[];
}) {
  const router = useRouter();
  const [view, setView] = useState<MomentsView>(initialView);
  const [mounted, setMounted] = useState({
    map: initialView === "map",
    tickets: initialView === "tickets",
    gallery: initialView === "gallery",
  });

  // 浏览器前进/后退或外链跳转后，以服务端参数为准
  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    setMounted((prev) => (prev[view] ? prev : { ...prev, [view]: true }));
  }, [view]);

  function switchView(next: MomentsView) {
    if (next === view) return;
    setView(next);
    router.replace(VIEW_URLS[next], { scroll: false });
  }

  return (
    <div>
      <div className="relative mt-5 flex w-full max-w-sm rounded-full border border-border/60 bg-secondary/70 p-1">
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-card shadow-[0_6px_16px_-10px_rgba(15,23,42,0.45)] transition-transform duration-300 ease-out",
            view === "tickets" && "translate-x-full",
            view === "gallery" && "translate-x-[200%]",
          )}
        />
        {VIEW_OPTIONS.map((option) => {
          const Icon = option.icon;
          const active = view === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => switchView(option.id)}
              aria-pressed={active}
              className={cn(
                "relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-colors duration-250",
                active
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {option.label}
            </button>
          );
        })}
      </div>

      <div
        className={cn(
          "mt-5",
          view === "map"
            ? "block duration-300 animate-in fade-in-0"
            : "hidden",
        )}
      >
        {mounted.map ? (
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0">
              <FootprintsView
                places={places}
                routes={routes}
                stats={stats}
                active={view === "map"}
                visitedProvinces={progress.provinces.map((p) => ({
                  name: p.label,
                  count: p.count,
                }))}
                visitedRegions={visitedRegions}
                plannedRegions={plannedRegions}
              />
            </div>
            <FootprintProgress {...progress} />
          </div>
        ) : null}
      </div>

      <div
        className={cn(
          "mt-5",
          view === "tickets"
            ? "block duration-300 animate-in fade-in-0"
            : "hidden",
        )}
      >
        {mounted.tickets ? (
          <div className="mx-auto w-full max-w-3xl">
            <TicketsBrowser
              tickets={tickets}
              initialCity={city}
              passport={passport}
              passportCities={passportCities}
            />
          </div>
        ) : null}
      </div>

      <div
        className={cn(
          "mt-5",
          view === "gallery"
            ? "block duration-300 animate-in fade-in-0"
            : "hidden",
        )}
      >
        {mounted.gallery ? <PhotoWall checkIns={gallery} /> : null}
      </div>
    </div>
  );
}
