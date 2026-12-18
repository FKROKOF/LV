"use client";

import Link from "next/link";
import { CalendarDays, MapPin, Navigation } from "lucide-react";
import { TripRowActions } from "@/components/dashboard/trip-row-actions";
import { CityCoverBackdrop, useCityCover } from "@/components/trip/city-cover";
import { cn } from "@/lib/utils";

export type DashboardTripCardData = {
  id: string;
  title: string;
  destination: string;
  dateLabel: string;
  statusLabel: string;
  statusClassName: string;
  progress: number;
};

/**
 * 首页行程列表卡片：头部复用行程卡片（TripCard）的城市封面样式，
 * 下方保留日期、状态与进度条。
 */
export function DashboardTripCard({ trip }: { trip: DashboardTripCardData }) {
  const cityCover = useCityCover(trip.destination);
  const hasCover = Boolean(cityCover.src);

  return (
    <article
      className={cn(
        "group overflow-hidden rounded-3xl bg-card/85 backdrop-blur-sm transition-all duration-300 active:scale-[0.99]",
        "shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:-translate-y-0.5 hover:shadow-[0_16px_44px_rgb(0,0,0,0.09)]",
      )}
    >
      {/* 城市封面头部（与 TripCard 同款） */}
      <div
        className={cn(
          "relative overflow-hidden px-4 pb-4 pt-4 sm:px-5 sm:pb-5 sm:pt-5",
          !hasCover && "trip-gradient-a",
        )}
      >
        {hasCover ? (
          <CityCoverBackdrop
            src={cityCover.src}
            destination={trip.destination}
            sizes="(max-width: 640px) 100vw, 1152px"
            imageClassName="group-hover:scale-[1.03]"
            onError={cityCover.onError}
          />
        ) : (
          <>
            <span className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/40 blur-2xl" aria-hidden />
            <span className="pointer-events-none absolute -bottom-10 left-10 h-20 w-20 rounded-full bg-white/30 blur-2xl" aria-hidden />
          </>
        )}

        <div className="relative flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/75 text-lg font-semibold text-primary ring-1 ring-white/60 backdrop-blur">
            {trip.destination.slice(0, 1)}
          </span>

          <Link href={`/trips/${trip.id}`} className="min-w-0 flex-1">
            <p
              className={cn(
                "truncate text-[15px] font-semibold leading-snug transition-colors sm:text-base",
                hasCover
                  ? "text-white drop-shadow-sm"
                  : "text-foreground group-hover:text-primary",
              )}
            >
              {trip.title}
            </p>
            <p
              className={cn(
                "mt-1 flex items-center gap-1 text-xs",
                hasCover ? "text-white/80" : "text-muted-foreground",
              )}
            >
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate">{trip.destination}</span>
            </p>
          </Link>

          <div className="flex shrink-0 items-center gap-1">
            <TripRowActions
              tripId={trip.id}
              title={trip.title}
              destination={trip.destination}
              onGlass={hasCover}
            />
            <Link
              href={`/trips/${trip.id}`}
              aria-label={`查看 ${trip.title}`}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-full transition-all duration-200 active:scale-90",
                hasCover
                  ? "bg-white/20 text-white ring-1 ring-white/25 backdrop-blur hover:bg-white/30"
                  : "bg-secondary/80 text-primary hover:bg-primary hover:text-primary-foreground",
              )}
            >
              <Navigation className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="space-y-2.5 px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1 truncate">
            <CalendarDays className="h-3 w-3 shrink-0" />
            {trip.dateLabel}
          </span>
          <span
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
              trip.statusClassName,
            )}
          >
            {trip.statusLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-emerald-500"
              style={{ width: `${trip.progress}%` }}
            />
          </div>
          <span className="w-8 text-right text-[10px] tabular-nums text-slate-400">
            {trip.progress}%
          </span>
        </div>
      </div>
    </article>
  );
}
