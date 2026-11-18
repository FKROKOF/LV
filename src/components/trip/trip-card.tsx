import Link from "next/link";
import { CalendarDays, ChevronRight, Layers, MapPin, Wallet } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getBudgetLabel, getTripStatusMeta } from "@/lib/constants";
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
  createdAt: Date;
  itineraryCount: number;
};

export function TripCard({ trip }: { trip: TripCardData }) {
  const status = getTripStatusMeta(trip.status);

  return (
    <div className="group relative h-full">
      <Link
        href={`/trips/${trip.id}`}
        className="block h-full rounded-xl focus-visible:outline-none"
      >
        <Card className="h-full transition-all group-hover:-translate-y-0.5 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring">
          <CardHeader className="pb-3 pr-12">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-500 text-lg font-semibold text-white">
                {trip.destination.slice(0, 1)}
              </span>
              <div className="min-w-0">
                <h3 className="truncate font-semibold leading-snug group-hover:text-primary">
                  {trip.title}
                </h3>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="h-3 w-3" />
                  {trip.destination}
                </p>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4" />
                {trip.days} 天
              </span>
              <span className="flex items-center gap-1.5">
                <Wallet className="h-4 w-4" />
                {getBudgetLabel(trip.budget)}
              </span>
              <span className="flex items-center gap-1.5">
                <Layers className="h-4 w-4" />
                {trip.itineraryCount > 0 ? `${trip.itineraryCount} 个方案` : "暂无方案"}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span
                  className={cn(
                    "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                    status.className,
                  )}
                >
                  {status.label}
                </span>
                <span className="truncate">创建于 {formatDate(trip.createdAt)}</span>
              </span>
              <span className="flex shrink-0 items-center gap-0.5 font-medium text-primary">
                查看详情
                <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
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
