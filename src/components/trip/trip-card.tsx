"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CalendarDays, ChevronRight, Layers, MapPin, Wallet } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { getBudgetLabel, getTripDisplayStatus } from "@/lib/constants";
import { resolveDestinationCover } from "@/lib/cover-resolve";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { TripCardActions } from "@/components/trip/trip-card-actions";

export type TripCardData = {
  id: string;
  title: string;
  destination: string;
  days: number;
  budget: string;
  status: string;
  endDate: Date | null;
  createdAt: Date;
  itineraryCount: number;
};

const GRADIENTS = [
  "trip-gradient-a",
  "trip-gradient-b",
  "trip-gradient-c",
  "trip-gradient-d",
] as const;

function pickGradient(id: string) {
  const seed = id.charCodeAt(id.length - 1) + id.charCodeAt(0);
  return GRADIENTS[seed % GRADIENTS.length];
}

export function TripCard({ trip }: { trip: TripCardData }) {
  const status = getTripDisplayStatus(trip.status, trip.endDate);
  const gradient = pickGradient(trip.id);
  const cityCoverSrc = resolveDestinationCover(trip.destination);
  const [cityCoverFailed, setCityCoverFailed] = useState(false);
  const hasCover = Boolean(cityCoverSrc) && !cityCoverFailed;

  return (
    <div className="group relative h-full">
      <Link
        href={`/trips/${trip.id}`}
        className="block h-full rounded-[20px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        <Card className="h-full overflow-hidden transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-card-hover">
          {/* 城市封面头部 */}
          <div className={cn("relative overflow-hidden px-5 pb-5 pt-5", !hasCover && gradient)}>
            {hasCover ? (
              <Image
                src={cityCoverSrc as string}
                alt={`${trip.destination}城市地标风景`}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                onError={() => setCityCoverFailed(true)}
              />
            ) : (
              <>
                <span className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/40 blur-2xl" aria-hidden />
                <span className="pointer-events-none absolute -bottom-10 left-10 h-20 w-20 rounded-full bg-white/30 blur-2xl" aria-hidden />
              </>
            )}
            <div
              className={cn(
                "absolute inset-0",
                hasCover && "bg-gradient-to-r from-[#0B1220]/55 via-[#0B1220]/25 to-[#0B1220]/10",
              )}
              aria-hidden
            />
            <div className="relative flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/75 text-lg font-semibold text-primary ring-1 ring-white/60 backdrop-blur">
                {trip.destination.slice(0, 1)}
              </span>
              <div className="min-w-0">
                <h3
                  className={cn(
                    "truncate text-[15px] font-semibold leading-snug transition-colors",
                    hasCover
                      ? "text-white drop-shadow-sm"
                      : "text-foreground group-hover:text-primary",
                  )}
                >
                  {trip.title}
                </h3>
                <p
                  className={cn(
                    "mt-1 flex items-center gap-1 text-xs",
                    hasCover ? "text-white/80" : "text-muted-foreground",
                  )}
                >
                  <MapPin className="h-3 w-3" />
                  {trip.destination}
                </p>
              </div>
            </div>
          </div>

          <CardContent className="space-y-4 p-5 pt-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" />
                {trip.days} 天
              </span>
              <span className="flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5" />
                {getBudgetLabel(trip.budget)}
              </span>
              <span className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5" />
                {trip.itineraryCount > 0 ? `${trip.itineraryCount} 个方案` : "暂无方案"}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span
                  className={cn(
                    "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                    status.className,
                  )}
                >
                  {status.label}
                </span>
                <span className="truncate text-muted-foreground/80">
                  创建于 {formatDate(trip.createdAt)}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-primary/80 transition-colors group-hover:text-primary">
                查看详情
                <ChevronRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
              </span>
            </div>
          </CardContent>
        </Card>
      </Link>

      <div className="absolute right-2 top-2.5">
        <TripCardActions
          tripId={trip.id}
          title={trip.title}
          destination={trip.destination}
          days={trip.days}
        />
      </div>
    </div>
  );
}
