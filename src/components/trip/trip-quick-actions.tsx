"use client";

import { useRouter } from "next/navigation";
import {
  CalendarPlus,
  Link2,
  ListChecks,
  Map,
  Plane,
  Sparkles,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type QuickAction = {
  key: string;
  label: string;
  hint: string;
  icon: typeof Wallet;
  tone: string;
  onClick: () => void;
};

/** 快捷操作网格：把散落各处的功能收拢成一行入口 */
export function TripQuickActions({
  tripId,
  hotelName,
  onOpenBudget,
  onOpenMap,
  onOpenChecklist,
  onShare,
  onExportCalendar,
}: {
  tripId: string;
  hotelName: string | null;
  onOpenBudget: () => void;
  onOpenMap: () => void;
  onOpenChecklist: () => void;
  onShare: () => void;
  onExportCalendar: () => void;
}) {
  const router = useRouter();

  const actions: QuickAction[] = [
    {
      key: "expenses",
      label: "预算与账本",
      hint: "记录花费",
      icon: Wallet,
      tone: "bg-[hsl(var(--coral))]/12 text-[hsl(var(--coral))]",
      onClick: onOpenBudget,
    },
    {
      key: "regenerate",
      label: "生成攻略",
      hint: "重新生成方案",
      icon: Sparkles,
      tone: "bg-primary/10 text-primary",
      onClick: () => router.push(`/trips/${tripId}/variants`),
    },
    {
      key: "map",
      label: "行程地图",
      hint: "查看当日路线",
      icon: Map,
      tone: "bg-[hsl(var(--sky))]/12 text-[hsl(var(--sky))]",
      onClick: onOpenMap,
    },
    {
      key: "checklist",
      label: "行前准备",
      hint: "出发清单",
      icon: ListChecks,
      tone: "bg-[hsl(var(--mint))]/14 text-[hsl(var(--mint))]",
      onClick: onOpenChecklist,
    },
    {
      key: "ics",
      label: "导出日历",
      hint: "图片 / .ics",
      icon: CalendarPlus,
      tone: "bg-violet-500/12 text-violet-500",
      onClick: onExportCalendar,
    },
    {
      key: "share",
      label: "分享行程",
      hint: "只读链接",
      icon: Link2,
      tone: "bg-sky-500/12 text-sky-500",
      onClick: onShare,
    },
    {
      key: "booking",
      label: "车次/酒店",
      hint: hotelName ? "已记录住宿" : "待补充",
      icon: Plane,
      tone: "bg-amber-500/12 text-amber-600",
      onClick: () =>
        toast(
          hotelName
            ? `已记录住宿：${hotelName}`
            : "暂未填写车次或酒店信息，可在创建行程时补充",
        ),
    },
  ];

  return (
    <div className="rounded-2xl border border-border/70 bg-card/80 p-2 shadow-sm backdrop-blur-sm">
      <div className="grid grid-cols-4 gap-1 sm:grid-cols-7">
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.key}
              type="button"
              onClick={action.onClick}
              title={action.hint}
              className="group flex flex-col items-center gap-1.5 rounded-xl px-1 py-2.5 text-center transition-colors hover:bg-secondary/60 active:scale-[0.97]"
            >
              <span
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-xl transition-transform group-hover:-translate-y-0.5",
                  action.tone,
                )}
              >
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-foreground/85">
                {action.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
