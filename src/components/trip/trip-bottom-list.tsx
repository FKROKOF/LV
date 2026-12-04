"use client";

import { useState } from "react";
import {
  BedDouble,
  ChevronRight,
  ChevronDown,
  Ticket,
  TriangleAlert,
  Luggage,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { TripReminder } from "@/lib/trip-reminders";

type ListRowProps = {
  icon: typeof Ticket;
  tone: string;
  title: string;
  subtitle: string;
  value?: string;
  expandable?: boolean;
  expanded?: boolean;
  onClick?: () => void;
  children?: React.ReactNode;
};

function ListRow({
  icon: Icon,
  tone,
  title,
  subtitle,
  value,
  expandable = false,
  expanded = false,
  onClick,
  children,
}: ListRowProps) {
  return (
    <div>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-secondary/40 active:bg-secondary/60"
      >
        <span
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
            tone,
          )}
        >
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium leading-tight">{title}</span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {subtitle}
          </span>
        </span>
        {value ? (
          <span className="shrink-0 text-xs text-muted-foreground">{value}</span>
        ) : null}
        {expandable ? (
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-muted-foreground/70 transition-transform",
              expanded ? "rotate-180" : "",
            )}
          />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" />
        )}
      </button>
      {expandable && expanded ? (
        <div className="animate-in fade-in-0 slide-in-from-top-1 border-t border-border/50 bg-secondary/20 px-4 py-3 duration-200">
          {children}
        </div>
      ) : null}
    </div>
  );
}

export type TripBottomListProps = {
  checklistDone: number;
  checklistTotal: number;
  hotelName: string | null;
  hotelAddress: string | null;
  hotelNeed: string;
  bookingItems: string[];
  reminders: TripReminder[];
  onOpenChecklist?: () => void;
};

/** 底部聚合列表：iOS 设置风格的分组列表 */
export function TripBottomList({
  checklistDone,
  checklistTotal,
  hotelName,
  hotelAddress,
  hotelNeed,
  bookingItems,
  reminders,
  onOpenChecklist,
}: TripBottomListProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const toggle = (key: string) =>
    setExpanded((current) => (current === key ? null : key));

  const openChecklist =
    onOpenChecklist ??
    (() =>
      document
        .getElementById("trip-checklist")
        ?.scrollIntoView({ behavior: "smooth", block: "start" }));

  const checklistSubtitle =
    checklistTotal === 0
      ? "还没有添加准备事项"
      : checklistDone === checklistTotal
        ? "全部准备完成，可以出发"
        : `还有 ${checklistTotal - checklistDone} 项待准备`;

  const hotelSubtitle = hotelName
    ? hotelName
    : hotelNeed === "already_booked"
      ? "已选择自行安排住宿"
      : "暂未填写，系统会推荐住宿区域";

  return (
    <section className="mt-6">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-sm font-semibold">出行准备</h2>
        <span className="text-[11px] text-muted-foreground">出发前逐项核对</span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
        <div className="divide-y divide-border/60">
          <ListRow
            icon={Ticket}
            tone="bg-[hsl(var(--sky))]/12 text-[hsl(var(--sky))]"
            title="抢票计划"
            subtitle={
              bookingItems.length > 0
                ? "交通班次待预订或确认"
                : "暂无待预订的交通班次"
            }
            value={`${bookingItems.length} 项`}
            expandable
            expanded={expanded === "booking"}
            onClick={() => toggle("booking")}
          >
            {bookingItems.length > 0 ? (
              <ul className="space-y-1.5">
                {bookingItems.map((item) => (
                  <li key={item} className="text-xs text-foreground/75">
                    {item}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">
                方案里暂时没有需要单独预订的交通班次
              </p>
            )}
          </ListRow>

          <ListRow
            icon={Luggage}
            tone="bg-[hsl(var(--mint))]/14 text-[hsl(var(--mint))]"
            title="行前准备清单"
            subtitle={checklistSubtitle}
            value={
              checklistTotal > 0 ? `${checklistDone}/${checklistTotal}` : undefined
            }
            onClick={openChecklist}
          />

          <ListRow
            icon={BedDouble}
            tone="bg-violet-500/12 text-violet-500"
            title="酒店预订信息"
            subtitle={hotelSubtitle}
            value={hotelName ? "已填写" : "待补充"}
            expandable
            expanded={expanded === "hotel"}
            onClick={() => toggle("hotel")}
          >
            <dl className="space-y-1.5 text-xs">
              <div className="flex gap-2">
                <dt className="shrink-0 text-muted-foreground">住宿</dt>
                <dd className="text-foreground/80">{hotelName || "尚未填写"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="shrink-0 text-muted-foreground">地址</dt>
                <dd className="text-foreground/80">{hotelAddress || "尚未填写"}</dd>
              </div>
            </dl>
          </ListRow>

          <ListRow
            icon={TriangleAlert}
            tone="bg-amber-500/12 text-amber-600"
            title="出行提醒与核对"
            subtitle={
              reminders.length > 0 ? "出发前建议确认以下事项" : "暂无需核对事项"
            }
            value={`${reminders.length} 条`}
            expandable
            expanded={expanded === "reminders"}
            onClick={() => toggle("reminders")}
          >
            {reminders.length > 0 ? (
              <ul className="space-y-2">
                {reminders.map((reminder) => (
                  <li key={reminder.title} className="text-xs">
                    <p className="font-medium text-foreground/85">
                      {reminder.title}
                    </p>
                    <p className="mt-0.5 text-muted-foreground">{reminder.detail}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">一切就绪</p>
            )}
          </ListRow>
        </div>
      </div>
    </section>
  );
}
