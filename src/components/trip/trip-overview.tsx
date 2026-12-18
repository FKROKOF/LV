"use client";

import { useMemo } from "react";
import {
  ArrowRight,
  CalendarDays,
  Gauge,
  MapPin,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { CityCoverBackdrop, useCityCover } from "@/components/trip/city-cover";
import { summarizeExpenses } from "@/lib/expenses";
import { cn } from "@/lib/utils";

type OverviewExpense = {
  type: string;
  amount: number;
  category: string;
};

export type TripOverviewProps = {
  title: string;
  summary: string;
  suitableFor: string | null;
  origin: string | null;
  destination: string;
  startDate: string | null;
  endDate: string | null;
  days: number;
  headcount: number;
  paceLabel: string;
  budgetAmount: number | null;
  expenses: OverviewExpense[];
  dayThemes: { dayIndex: number; theme: string }[];
  statusLabel: string;
  variantLabel: string;
};

const CATEGORY_COLORS: Record<string, string> = {
  交通: "hsl(var(--sky))",
  住宿: "#7c6cf0",
  餐饮: "hsl(var(--coral))",
  门票: "#f0b429",
  购物: "#e5709b",
  娱乐: "hsl(var(--mint))",
  其他: "#94a3b8",
};

const FALLBACK_COLOR = "#8ba0b6";

function formatMoney(value: number) {
  return `¥${Math.round(value).toLocaleString("zh-CN")}`;
}

function formatMonthDay(value: string) {
  const date = new Date(value);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function formatRange(startDate: string | null, endDate: string | null, days: number) {
  if (!startDate) return `${days} 天`;
  if (!endDate) return `${formatMonthDay(startDate)} 起 · ${days} 天`;
  return `${formatMonthDay(startDate)} - ${formatMonthDay(endDate)}`;
}

/** 顶部行程概览：把标题、元信息、预算看板与前三日主题聚合到一张卡里 */
export function TripOverviewCard(props: TripOverviewProps) {
  const {
    title,
    summary,
    suitableFor,
    origin,
    destination,
    startDate,
    endDate,
    days,
    headcount,
    paceLabel,
    budgetAmount,
    expenses,
    dayThemes,
    statusLabel,
    variantLabel,
  } = props;

  const cityCover = useCityCover(destination);
  const hasCover = Boolean(cityCover.src);

  const summaryData = useMemo(
    () => summarizeExpenses(expenses, headcount, budgetAmount),
    [expenses, headcount, budgetAmount],
  );

  const categorySegments = useMemo(() => {
    const totals = new Map<string, number>();
    expenses.forEach((expense) => {
      const delta = expense.type === "refund" ? -expense.amount : expense.amount;
      totals.set(expense.category, (totals.get(expense.category) ?? 0) + delta);
    });

    return Array.from(totals.entries())
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([category, value]) => ({
        category,
        value,
        color: CATEGORY_COLORS[category] ?? FALLBACK_COLOR,
      }));
  }, [expenses]);

  const spent = summaryData.net;
  const totalForBar = categorySegments.reduce((sum, item) => sum + item.value, 0);
  const overBudget =
    budgetAmount !== null && summaryData.net > budgetAmount
      ? summaryData.net - budgetAmount
      : null;

  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-[28px] p-6 text-white shadow-[0_30px_80px_-50px_rgba(9,38,50,0.9)] sm:p-8",
        !hasCover && "bg-gradient-to-br from-[#0f2f3d] via-[#124653] to-[#0b2430]",
      )}
    >
      {hasCover ? (
        <>
          <CityCoverBackdrop
            src={cityCover.src}
            destination={destination}
            sizes="(max-width: 1152px) 100vw, 1152px"
            priority
            imageClassName="scale-[1.02]"
            overlayClassName="bg-gradient-to-r from-[#0B1220]/90 via-[#0B1220]/76 to-[#0B1220]/56"
            onError={cityCover.onError}
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1220]/70 via-[#0B1220]/10 to-[#0B1220]/20"
            aria-hidden
          />
        </>
      ) : (
        <>
          <div
            className="pointer-events-none absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                "radial-gradient(rgba(255,255,255,0.16) 1px, transparent 1px)",
              backgroundSize: "16px 16px",
            }}
            aria-hidden
          />
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[hsl(var(--sky))]/30 blur-3xl" aria-hidden />
        </>
      )}

      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium backdrop-blur">
              方案 {variantLabel}
            </span>
            <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90 backdrop-blur">
              {statusLabel}
            </span>
            <span className="rounded-full border border-white/20 px-2.5 py-0.5 text-[11px] text-white/70">
              节奏 · {paceLabel}
            </span>
          </div>
          <span className="flex items-center gap-1 text-[11px] text-white/60">
            <Sparkles className="h-3.5 w-3.5" />
            AI 行程控制台
          </span>
        </div>

        <h1 className="mt-4 text-[26px] font-semibold leading-tight tracking-tight sm:text-[30px]">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/70">
          {summary || "还没有行程简介"}
        </p>
        {suitableFor ? (
          <p className="mt-1 text-xs text-white/50">适合：{suitableFor}</p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/75">
          <span className="flex items-center gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" />
            {formatRange(startDate, endDate, days)}
          </span>
          <span className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" />
            {headcount} 人
          </span>
          <span className="flex items-center gap-1.5">
            <Gauge className="h-3.5 w-3.5" />
            {paceLabel}
          </span>
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            {origin ? `${origin} → ${destination}` : destination}
          </span>
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
          <div className="rounded-2xl border border-white/12 bg-white/[0.07] p-4 backdrop-blur-md sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-end gap-5">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.14em] text-white/45">
                    总花费
                  </p>
                  <p className="mt-1 text-2xl font-semibold leading-none">
                    {formatMoney(spent)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-[0.14em] text-white/45">
                    人均
                  </p>
                  <p className="mt-1 text-lg font-medium leading-none text-white/85">
                    {formatMoney(summaryData.perPerson)}
                  </p>
                </div>
              </div>
              <div className="text-right">
                {budgetAmount !== null ? (
                  <>
                    <p className="text-[11px] uppercase tracking-[0.14em] text-white/45">
                      预算 {formatMoney(budgetAmount)}
                    </p>
                    <p
                      className={cn(
                        "mt-1 text-xs font-medium",
                        overBudget !== null ? "text-[#ff9d9d]" : "text-[#8ee0c3]",
                      )}
                    >
                      {overBudget !== null
                        ? `超出预算 ${formatMoney(overBudget)}`
                        : `剩余 ${formatMoney(summaryData.remaining ?? 0)}`}
                    </p>
                  </>
                ) : (
                  <p className="text-xs text-white/50">未设置预算</p>
                )}
              </div>
            </div>

            <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-white/12">
              {totalForBar > 0 ? (
                categorySegments.map((segment) => (
                  <span
                    key={segment.category}
                    className="h-full first:rounded-l-full last:rounded-r-full"
                    style={{
                      width: `${(segment.value / totalForBar) * 100}%`,
                      backgroundColor: segment.color,
                    }}
                    title={`${segment.category} ${formatMoney(segment.value)}`}
                  />
                ))
              ) : (
                <span className="h-full w-full bg-white/15" />
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-white/65">
              {categorySegments.length > 0 ? (
                categorySegments.slice(0, 5).map((segment) => (
                  <span key={segment.category} className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: segment.color }}
                    />
                    {segment.category}
                    <span className="text-white/40">
                      {Math.round((segment.value / totalForBar) * 100)}%
                    </span>
                  </span>
                ))
              ) : (
                <span className="text-white/45">
                  还没有记账，展开下方「预算与账本」记录第一笔花费
                </span>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-md">
            <div className="flex items-center justify-between">
              <p className="text-[11px] uppercase tracking-[0.14em] text-white/45">
                日程速览
              </p>
              <Wallet className="h-3.5 w-3.5 text-white/30" />
            </div>
            <ul className="mt-3 space-y-2.5">
              {dayThemes.slice(0, 3).map((day) => (
                <li key={day.dayIndex} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-7 shrink-0 items-center justify-center rounded-md bg-white/12 text-[10px] font-semibold text-white/80">
                    D{day.dayIndex}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs leading-5 text-white/75">
                    {day.theme || "自由安排"}
                  </span>
                </li>
              ))}
              {dayThemes.length > 3 ? (
                <li className="pl-[38px] text-[11px] text-white/40">
                  还有 {dayThemes.length - 3} 天安排
                </li>
              ) : null}
              {dayThemes.length === 0 ? (
                <li className="text-xs text-white/45">暂无可预览的日程</li>
              ) : null}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------- 日期条 --------------------------------- */

const WEEKDAY_LABELS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const DAY_MS = 86_400_000;

type DayStatus = "upcoming" | "ongoing" | "finished";

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, offset: number) {
  return new Date(date.getTime() + offset * DAY_MS);
}

function getDayStatus(day: Date, today: Date): DayStatus {
  if (day.getTime() === today.getTime()) return "ongoing";
  return day < today ? "finished" : "upcoming";
}

const STATUS_LABEL: Record<DayStatus, string> = {
  upcoming: "未开始",
  ongoing: "进行中",
  finished: "已结束",
};

export type TripDayStripProps = {
  startDate: string | null;
  days: number;
  dayThemes: { dayIndex: number; theme: string }[];
  activeDay: number;
  onSelectDay: (dayNumber: number) => void;
};

/** 默认定位：优先今天，其次最近一个未开始的日子，最后回落到第 1 天 */
export function getInitialDayNumber(startDate: string | null, days: number) {
  const today = startOfDay(new Date());
  const base = startDate ? startOfDay(new Date(startDate)) : null;
  if (!base) return 1;

  for (let index = 0; index < days; index += 1) {
    if (addDays(base, index).getTime() === today.getTime()) return index + 1;
  }
  for (let index = 0; index < days; index += 1) {
    if (addDays(base, index) > today) return index + 1;
  }
  return 1;
}

/** 横向日期导航：按系统时间自动定位当前所在的一天 */
export function TripDayStrip({
  startDate,
  days,
  dayThemes,
  activeDay,
  onSelectDay,
}: TripDayStripProps) {
  const today = useMemo(() => startOfDay(new Date()), []);
  const themeByDay = useMemo(() => {
    const map = new Map<number, string>();
    dayThemes.forEach((day) => map.set(day.dayIndex, day.theme));
    return map;
  }, [dayThemes]);

  const items = useMemo(() => {
    const base = startDate ? startOfDay(new Date(startDate)) : null;
    return Array.from({ length: Math.max(days, 1) }, (_, index) => {
      const dayNumber = index + 1;
      const date = base ? addDays(base, index) : null;
      return {
        dayNumber,
        date,
        status: date ? getDayStatus(date, today) : ("upcoming" as DayStatus),
        theme: themeByDay.get(dayNumber) ?? "",
      };
    });
  }, [days, startDate, themeByDay, today]);

  const ongoingDay = items.find((item) => item.status === "ongoing")?.dayNumber;

  return (
    <section className="mt-5">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">行程日程</h2>
          {ongoingDay ? (
            <span className="flex items-center gap-1.5 rounded-full bg-[hsl(var(--coral))]/12 px-2.5 py-0.5 text-[11px] font-medium text-[hsl(var(--coral))]">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[hsl(var(--coral))]/60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[hsl(var(--coral))]" />
              </span>
              旅途进行中 · 第 {ongoingDay} 天
            </span>
          ) : null}
        </div>
        <span className="text-[11px] text-muted-foreground">左右滑动切换日期</span>
      </div>

      <div className="-mx-1 mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => {
          const selected = item.dayNumber === activeDay;
          return (
            <button
              key={item.dayNumber}
              type="button"
              onClick={() => onSelectDay(item.dayNumber)}
              className={cn(
                "group relative w-[104px] shrink-0 snap-start rounded-2xl border p-3 text-left transition-all",
                selected
                  ? "border-transparent bg-gradient-to-br from-[#123f4d] to-[#0d2b38] text-white shadow-lg shadow-[#0d2b38]/20"
                  : "border-border/70 bg-card hover:-translate-y-0.5 hover:border-border hover:shadow-sm",
              )}
            >
              <div className="flex items-baseline justify-between">
                <span className={cn("text-sm font-semibold", selected ? "text-white" : "text-foreground")}>
                  D{item.dayNumber}
                </span>
                <span className={cn("text-[10px]", selected ? "text-white/60" : "text-muted-foreground")}>
                  {item.date ? WEEKDAY_LABELS[item.date.getDay()] : "待定"}
                </span>
              </div>
              <p className={cn("mt-1 text-lg font-medium leading-none", selected ? "text-white" : "text-foreground")}>
                {item.date
                  ? `${String(item.date.getMonth() + 1).padStart(2, "0")}/${String(item.date.getDate()).padStart(2, "0")}`
                  : "—"}
              </p>
              <div className="mt-2.5 flex items-center gap-1.5">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    item.status === "ongoing"
                      ? "bg-[hsl(var(--coral))]"
                      : item.status === "finished"
                        ? selected
                          ? "bg-white/40"
                          : "bg-muted-foreground/40"
                        : selected
                          ? "bg-white/70"
                          : "bg-[hsl(var(--mint))]",
                  )}
                />
                <span className={cn("text-[10px]", selected ? "text-white/75" : "text-muted-foreground")}>
                  {STATUS_LABEL[item.status]}
                </span>
              </div>
              {item.theme ? (
                <p className={cn("mt-1.5 truncate text-[10px]", selected ? "text-white/55" : "text-muted-foreground/80")}>
                  {item.theme}
                </p>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-1 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground">
        <ArrowRight className="h-3 w-3" />
        {themeByDay.get(activeDay) || "这一天还没有安排"}
      </div>
    </section>
  );
}
