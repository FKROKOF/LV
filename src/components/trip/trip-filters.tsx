import Link from "next/link";
import { TRIP_STATUS_META, type TripStatus } from "@/lib/constants";
import { cn } from "@/lib/utils";

const FILTERS: { value: "all" | TripStatus; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "generating", label: TRIP_STATUS_META.generating.label },
  { value: "selected", label: TRIP_STATUS_META.selected.label },
  { value: "completed", label: TRIP_STATUS_META.completed.label },
];

export function TripFilters({
  current,
  counts,
  basePath = "/dashboard",
  keyword = "",
}: {
  current: "all" | TripStatus;
  counts: Record<"all" | TripStatus, number>;
  basePath?: string;
  keyword?: string;
}) {
  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {FILTERS.map((filter) => {
        const active = filter.value === current;
        const params = new URLSearchParams();
        if (filter.value !== "all") params.set("status", filter.value);
        if (keyword) params.set("q", keyword);
        const query = params.toString();
        return (
          <Link
            key={filter.value}
            href={query ? `${basePath}?${query}` : basePath}
            scroll={false}
            className={cn(
              "chip shrink-0 gap-1.5 px-3.5 py-1.5 text-[13px] transition-all duration-250",
              active ? "chip-active" : "",
            )}
          >
            {filter.label}
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
                active ? "bg-white/25 text-primary-foreground" : "bg-muted/80 text-muted-foreground",
              )}
            >
              {counts[filter.value]}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
