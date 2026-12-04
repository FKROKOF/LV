import Link from "next/link";
import { TRIP_STATUS_META, type TripStatus } from "@/lib/constants";
import { cn } from "@/lib/utils";

const FILTERS: { value: "all" | TripStatus; label: string }[] = [
  { value: "all", label: "全部" },
  { value: "generating", label: TRIP_STATUS_META.generating.label },
  {
    value: "pending_selection",
    label: TRIP_STATUS_META.pending_selection.label,
  },
  { value: "selected", label: TRIP_STATUS_META.selected.label },
  { value: "completed", label: TRIP_STATUS_META.completed.label },
];

export function TripFilters({
  current,
  counts,
  basePath = "/dashboard",
  keyword = "",
  variant = "chip",
}: {
  current: "all" | TripStatus;
  counts: Record<"all" | TripStatus, number>;
  basePath?: string;
  keyword?: string;
  /** chip：通用标签；capsule：首页胶囊筛选器 */
  variant?: "chip" | "capsule";
}) {
  const capsule = variant === "capsule";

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
              "shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-[13px] transition-all duration-200 active:scale-95",
              capsule
                ? cn(
                    "inline-flex rounded-full font-medium",
                    active
                      ? "bg-primary text-primary-foreground shadow-[0_8px_22px_hsl(var(--primary)/0.28)]"
                      : "bg-card/90 text-muted-foreground shadow-[0_4px_16px_rgb(0,0,0,0.04)] hover:text-foreground hover:shadow-[0_8px_20px_rgb(0,0,0,0.07)]",
                  )
                : cn("chip duration-250", active ? "chip-active" : ""),
            )}
          >
            {filter.label}
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[11px] tabular-nums",
                active
                  ? "bg-white/25 text-primary-foreground"
                  : "bg-muted/80 text-muted-foreground",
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
