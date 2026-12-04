"use client";

import { useState } from "react";
import { CalendarDays, MapPin, Route, Sparkles } from "lucide-react";
import type { DayPlan } from "@/lib/ai/schema";
import { AmapMap, type MapPlace } from "@/components/map/amap-map";
import { TripDayStrip } from "@/components/trip/trip-overview";

function formatMonthDay(value: string) {
  const date = new Date(value);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

/** 只读分享视图：仅展示时间线与地图，不含照片、账本与打卡心得 */
export function PublicTripView({
  title,
  summary,
  destination,
  origin,
  startDate,
  endDate,
  days,
  variantLabel,
  dayPlans,
  mapPlaces,
  fallbackPlaces,
}: {
  title: string;
  summary: string;
  destination: string;
  origin: string | null;
  startDate: string | null;
  endDate: string | null;
  days: number;
  variantLabel: string;
  dayPlans: DayPlan[];
  mapPlaces: MapPlace[];
  fallbackPlaces: { name: string; address?: string | null }[];
}) {
  const [activeDay, setActiveDay] = useState(
    dayPlans[0]?.dayIndex ?? 1,
  );
  const activeDayPlan =
    dayPlans.find((day) => day.dayIndex === activeDay) ?? dayPlans[0] ?? null;

  const dateRange = startDate
    ? endDate
      ? `${formatMonthDay(startDate)} - ${formatMonthDay(endDate)}`
      : `${formatMonthDay(startDate)} 起`
    : `${days} 天`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Route className="h-4 w-4" />
          </span>
          Bovue
        </span>
        <span className="rounded-full border bg-secondary/60 px-3 py-0.5 text-[11px] text-muted-foreground">
          只读分享
        </span>
      </div>

      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span className="rounded-full border bg-card px-2.5 py-0.5">
            方案 {variantLabel}
          </span>
          <span className="flex items-center gap-1">
            <CalendarDays className="h-3.5 w-3.5" />
            {dateRange}
          </span>
          <span className="flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5" />
            {origin ? `${origin} → ${destination}` : destination}
          </span>
          <span>{days} 天</span>
        </div>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
          {title}
        </h1>
        {summary ? (
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {summary}
          </p>
        ) : null}
      </header>

      <TripDayStrip
        startDate={startDate}
        days={Math.max(dayPlans.length, 1)}
        dayThemes={dayPlans.map((day) => ({
          dayIndex: day.dayIndex,
          theme: day.theme,
        }))}
        activeDay={activeDayPlan?.dayIndex ?? 1}
        onSelectDay={setActiveDay}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5">
          {activeDayPlan ? (
            <div
              key={activeDayPlan.dayIndex}
              className="animate-in fade-in-0 slide-in-from-bottom-1 duration-300"
            >
              <div className="flex items-baseline justify-between">
                <h2 className="text-base font-semibold">
                  Day {activeDayPlan.dayIndex}
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    {activeDayPlan.theme}
                  </span>
                </h2>
                <span className="text-[11px] text-muted-foreground">
                  {activeDayPlan.timeBlocks.length} 个安排
                </span>
              </div>

              <ol className="mt-4 space-y-0">
                {activeDayPlan.timeBlocks.map((block, index) => (
                  <li key={`${block.time}-${index}`} className="relative flex gap-3 pb-5">
                    {index < activeDayPlan.timeBlocks.length - 1 ? (
                      <span className="absolute left-[13px] top-6 h-full w-px bg-border" />
                    ) : null}
                    <span className="relative z-10 mt-1 flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border bg-background text-[10px] font-medium text-muted-foreground">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="text-xs font-medium tabular-nums text-muted-foreground">
                          {block.time}
                        </span>
                        <span className="text-sm font-medium">
                          {block.placeName || block.activity}
                        </span>
                      </div>
                      {block.placeName ? (
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          {block.activity}
                        </p>
                      ) : null}
                      {block.transportHint ? (
                        <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-secondary/70 px-2 py-0.5 text-[11px] text-muted-foreground">
                          <Sparkles className="h-3 w-3" />
                          {block.transportHint}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
                {activeDayPlan.timeBlocks.length === 0 ? (
                  <li className="text-sm text-muted-foreground">这一天暂无安排</li>
                ) : null}
              </ol>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">暂无行程安排</p>
          )}
        </section>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className="h-[360px] overflow-hidden rounded-2xl border border-border/70 bg-card">
            <AmapMap
              places={mapPlaces}
              activePlaceId={null}
              route={null}
              destination={destination}
              fallbackPlaces={fallbackPlaces}
            />
          </div>
          <p className="mt-2 px-1 text-[11px] text-muted-foreground">
            地图仅展示地点位置，照片与账本不会出现在分享页
          </p>
        </aside>
      </div>

      <footer className="mt-10 border-t pt-4 text-center text-[11px] text-muted-foreground">
        由 Bovue AI 旅行规划生成 · 只读分享
      </footer>
    </div>
  );
}
