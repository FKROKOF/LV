"use client";

import { useEffect, useRef, useState } from "react";
import {
  BusFront,
  CarFront,
  ChevronDown,
  Footprints,
  Loader2,
  Map as MapIcon,
  TrainFront,
} from "lucide-react";
import type {
  LegDetail,
  LegMode,
  LegOption,
  LegStep,
} from "@/lib/amap/leg-types";
import { formatDistance, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

type TransitExpandableProps = {
  tripId: string;
  /** 路段起点（上一个地点）；为空时退化为纯文字提示 */
  fromPlaceId: string | null;
  mode: LegMode;
  originName: string;
  destinationName: string;
  fallbackHint: string;
  /** 服务端已缓存的路线详情；为空时展开才请求 */
  initialDetail?: LegDetail | null;
  className?: string;
};

const MODE_META: Record<
  LegMode,
  { label: string; icon: typeof Footprints; tint: string }
> = {
  transit: {
    label: "公交 / 地铁",
    icon: BusFront,
    tint: "bg-primary/10 text-primary",
  },
  driving: {
    label: "驾车",
    icon: CarFront,
    tint: "bg-[hsl(var(--sky)/0.14)] text-[hsl(var(--sky))]",
  },
  walking: {
    label: "步行",
    icon: Footprints,
    tint: "bg-[hsl(var(--mint)/0.16)] text-[hsl(var(--mint))]",
  },
};

function stepIcon(type: LegStep["type"]) {
  if (type === "walk") return Footprints;
  if (type === "bus") return BusFront;
  if (type === "drive") return CarFront;
  return TrainFront;
}

function mainLine(option: LegOption) {
  return (
    option.steps.find(
      (step) =>
        step.type === "subway" || step.type === "bus" || step.type === "railway",
    )?.lineName ?? null
  );
}

function priceLabel(mode: LegMode, option: LegOption) {
  if (mode === "walking") return formatDistance(option.distance);
  if (mode === "driving") {
    return option.taxiCost ? `打车约 ¥${option.taxiCost}` : "打车费用未知";
  }
  return `¥${option.cost}`;
}

function minutesLabel(seconds: number) {
  return Math.max(1, Math.round(seconds / 60));
}

function shortLineName(name: string | null) {
  if (!name) return "公交";
  return name.replace(/\(.*?\)/g, "").replace("轨道交通", "").trim();
}

function TimelineNode({
  icon,
  title,
  subtitle,
  children,
  ringClassName,
}: {
  icon?: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
  ringClassName?: string;
}) {
  return (
    <div className="relative flex gap-3">
      <span
        className={cn(
          "relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-card",
          ringClassName,
        )}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 pb-0.5">
        <p className="text-xs font-medium leading-6 text-foreground">{title}</p>
        {subtitle ? (
          <div className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
            {subtitle}
          </div>
        ) : null}
        {children}
      </div>
    </div>
  );
}

function RideBlock({ step }: { step: LegStep }) {
  const Icon = stepIcon(step.type);
  return (
    <>
      <TimelineNode
        icon={<Icon className="h-3.5 w-3.5" />}
        title={step.fromStop ?? "上车"}
        ringClassName="border border-primary/30 bg-primary/10 text-primary"
        subtitle={
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-primary/12 px-1.5 py-0.5 text-[10px] font-medium text-primary">
              {shortLineName(step.lineName)}
            </span>
            {step.direction ? <span>往{step.direction}</span> : null}
          </span>
        }
      >
        <div className="mt-1.5 rounded-lg bg-secondary/40 px-2.5 py-1.5 text-[11px] text-muted-foreground">
          乘坐 {step.stopCount ?? "?"} 站 · 约{" "}
          {formatDuration(step.duration)}
        </div>
      </TimelineNode>
      <TimelineNode
        icon={<span className="h-1.5 w-1.5 rounded-full bg-primary" />}
        title={step.toStop ?? "下车"}
        ringClassName="border border-primary/40"
        subtitle="到站下车"
      />
    </>
  );
}

function TransitBody({
  detail,
  activeOptionId,
  onSelect,
  originName,
  destinationName,
}: {
  detail: LegDetail;
  activeOptionId: string | null;
  onSelect: (id: string) => void;
  originName: string;
  destinationName: string;
}) {
  const option =
    detail.options.find((item) => item.id === activeOptionId) ??
    detail.options[0];

  const rides = option.steps.filter(
    (step) => step.type === "subway" || step.type === "bus" || step.type === "railway",
  );
  const totalStops = rides.reduce((sum, step) => sum + (step.stopCount ?? 0), 0);
  const walkDistance = option.steps
    .filter((step) => step.type === "walk")
    .reduce((sum, step) => sum + step.distance, 0);

  return (
    <div>
      {detail.options.length > 1 ? (
        <div className="mb-2.5 flex gap-1 rounded-lg bg-secondary/60 p-0.5">
          {detail.options.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-pressed={item.id === option.id}
              className={cn(
                "flex-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
                item.id === option.id
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold text-foreground">
          全程 {formatDuration(option.duration)}
        </p>
        <span className="text-[11px] text-muted-foreground">¥{option.cost}</span>
      </div>

      <div className="mt-2 flex h-8 gap-1">
        {option.steps.map((step, index) => {
          const key = `${index}-${step.type}-${step.lineName ?? ""}`;
          const flexStyle = {
            flexGrow: Math.max(step.duration, 60),
            flexBasis: 0,
          };
          if (step.type === "walk") {
            return (
              <div
                key={key}
                style={flexStyle}
                className="flex min-w-[42px] items-center justify-center gap-1 rounded-md bg-[hsl(var(--mint)/0.14)] text-[10px] font-medium text-[hsl(var(--mint))]"
                title={`步行 ${formatDistance(step.distance)}`}
              >
                <Footprints className="h-3 w-3 shrink-0" />
                {minutesLabel(step.duration)}
              </div>
            );
          }
          return (
            <div
              key={key}
              style={flexStyle}
              className="flex min-w-[64px] items-center justify-center gap-1 rounded-md bg-primary/90 px-1.5 text-[10px] font-medium text-primary-foreground"
              title={step.lineName ?? "公共交通"}
            >
              <TrainFront className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {shortLineName(step.lineName)} {minutesLabel(step.duration)}
              </span>
            </div>
          );
        })}
      </div>

      <p className="mt-2 text-[11px] text-muted-foreground">
        共 {totalStops} 站 · 步行 {formatDistance(walkDistance)} · ¥
        {option.cost}
      </p>

      <div className="relative mt-3">
        <span
          aria-hidden
          className="absolute bottom-2 left-[11px] top-2 w-[2px] bg-border/70"
        />
        <div className="relative space-y-3">
          <TimelineNode
            icon={<span className="h-1.5 w-1.5 rounded-full bg-primary" />}
            title={`起点（${originName}）`}
            ringClassName="border-[3px] border-primary/35"
          />

          {option.steps.map((step, index) =>
            step.type === "walk" ? (
              <TimelineNode
                key={`${index}-walk-${step.distance}`}
                icon={<Footprints className="h-3.5 w-3.5 text-[hsl(var(--mint))]" />}
                title={`步行 ${formatDistance(step.distance)}`}
                ringClassName="border border-[hsl(var(--mint)/0.3)] bg-[hsl(var(--mint)/0.12)]"
                subtitle={`${step.instruction} · ${formatDuration(step.duration)}`}
              />
            ) : (
              <RideBlock
                key={`${index}-${step.type}-${step.lineName ?? ""}`}
                step={step}
              />
            ),
          )}

          <TimelineNode
            icon={<span className="h-1.5 w-1.5 rounded-full bg-primary" />}
            title={`终点（${destinationName}）`}
            ringClassName="border-[3px] border-primary/35"
          />
        </div>
      </div>
    </div>
  );
}

function DrivingBody({ option }: { option: LegOption }) {
  const metrics = [
    { label: "距离", value: formatDistance(option.distance) },
    { label: "预计用时", value: formatDuration(option.duration) },
    { label: "红绿灯", value: `${option.trafficLights ?? 0} 个` },
    {
      label: "打车预估",
      value: option.taxiCost ? `¥${option.taxiCost}` : "--",
    },
  ];

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {metrics.map((item) => (
          <div
            key={item.label}
            className="rounded-lg bg-secondary/50 px-2.5 py-2"
          >
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground/80">
              {item.label}
            </p>
            <p className="mt-0.5 text-xs font-medium text-foreground">
              {item.value}
            </p>
          </div>
        ))}
      </div>
      {option.tolls ? (
        <p className="mt-2 text-[11px] text-muted-foreground">
          过路费约 ¥{option.tolls}
        </p>
      ) : null}
      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        用时与费用会随实时路况浮动，出发前可再确认一次。
      </p>
    </div>
  );
}

function WalkingBody({ option }: { option: LegOption }) {
  return (
    <div>
      <div className="flex items-center gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground/80">
            距离
          </p>
          <p className="mt-0.5 text-sm font-medium text-foreground">
            {formatDistance(option.distance)}
          </p>
        </div>
        <span className="h-7 w-px bg-border/70" />
        <div>
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground/80">
            耗时
          </p>
          <p className="mt-0.5 text-sm font-medium text-foreground">
            {formatDuration(option.duration)}
          </p>
        </div>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        {option.steps[0]?.instruction ?? "沿当前道路步行即可到达"}
      </p>
    </div>
  );
}

export function TransitExpandable({
  tripId,
  fromPlaceId,
  mode,
  originName,
  destinationName,
  fallbackHint,
  initialDetail,
  className,
}: TransitExpandableProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<
    Partial<Record<LegMode, LegDetail>>
  >(() => (initialDetail ? { [initialDetail.mode]: initialDetail } : {}));
  const [activeOptionId, setActiveOptionId] = useState<string | null>(null);
  const requestsRef = useRef<Partial<Record<LegMode, Promise<LegDetail>>>>({});

  const meta = MODE_META[mode];
  const ModeIcon = meta.icon;
  const cached = details[mode] ?? null;
  const preview =
    cached ??
    (initialDetail?.mode === mode ? initialDetail : null);
  const summary = preview?.options[0] ?? null;

  useEffect(() => {
    if (!open || !fromPlaceId) return;
    if (details[mode] || initialDetail?.mode === mode) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    const request =
      requestsRef.current[mode] ??
      fetch(`/api/trips/${tripId}/legs/${fromPlaceId}?mode=${mode}`, {
        method: "POST",
      }).then(
        async (response) => {
          const data = (await response.json()) as LegDetail & { error?: string };
          if (!response.ok) {
            throw new Error(data?.error ?? "路线获取失败，请稍后再试");
          }
          return data;
        },
      );
    requestsRef.current[mode] = request;

    request
      .then((detail) => {
        if (cancelled) return;
        setDetails((previous) => ({ ...previous, [detail.mode]: detail }));
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : "路线获取失败");
        delete requestsRef.current[mode];
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, mode, details, initialDetail, fromPlaceId, tripId]);

  const option = summary;
  const line = option ? mainLine(option) : null;

  return (
    <div className={cn("mt-2", className)}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={
          summary
            ? `查看前往${destinationName}的交通详情`
            : `规划前往${destinationName}的路线`
        }
        className={cn(
          "flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors",
          summary
            ? "border-border/70 bg-secondary/25 hover:bg-secondary/45"
            : "border-dashed border-border/80 bg-secondary/20 hover:border-primary/40 hover:bg-secondary/40",
          open &&
            (summary ? "bg-secondary/45" : "border-primary/40 bg-secondary/40"),
        )}
      >
        <span
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
            summary ? meta.tint : "bg-secondary/70 text-muted-foreground",
          )}
        >
          {summary ? (
            <ModeIcon className="h-3.5 w-3.5" />
          ) : (
            <MapIcon className="h-3.5 w-3.5" />
          )}
        </span>

        {summary ? (
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-medium text-foreground">{meta.label}</span>
              <span className="text-muted-foreground">
                {formatDuration(summary.duration)}
              </span>
              <span className="text-muted-foreground/50">·</span>
              <span className="text-muted-foreground">
                {priceLabel(mode, summary)}
              </span>
            </span>
            {option && mode === "transit" && line ? (
              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                {line}
                {option.walkingDistance > 0
                  ? ` · 步行 ${formatDistance(option.walkingDistance)}`
                  : ""}
              </span>
            ) : option && mode === "driving" ? (
              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                {formatDistance(option.distance)}
                {option.trafficLights
                  ? ` · ${option.trafficLights} 个红绿灯`
                  : ""}
              </span>
            ) : option && mode === "walking" ? (
              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                {formatDistance(option.distance)} · 前往 {destinationName}
              </span>
            ) : null}
          </span>
        ) : (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-medium text-foreground/80">
              {loading ? "正在规划路线…" : "点击规划到此处的路线"}
            </span>
            <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
              {meta.label} · {originName} → {destinationName}
            </span>
          </span>
        )}

        {loading && !summary ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
        ) : (
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
              open && "rotate-180",
            )}
          />
        )}
      </button>

      <div
        className={cn(
          "grid transition-all duration-300 ease-out",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <div
            className={cn(
              "mt-1.5 rounded-xl border border-border/60 bg-card/80 p-3",
              !open && "pointer-events-none",
            )}
          >
            {loading ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                正在规划路线…
              </p>
            ) : !preview || preview.options.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {error
                  ? fallbackHint
                    ? `${error}，暂以文字提示代替`
                    : `${error}，请稍后重试`
                  : "暂时没有获取到路线详情"}
              </p>
            ) : mode === "transit" ? (
              <TransitBody
                detail={preview}
                activeOptionId={activeOptionId}
                onSelect={setActiveOptionId}
                originName={originName}
                destinationName={destinationName}
              />
            ) : mode === "driving" ? (
              <DrivingBody option={preview.options[0]} />
            ) : (
              <WalkingBody option={preview.options[0]} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
