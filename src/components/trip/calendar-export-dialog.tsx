"use client";

import { useRef, useState } from "react";
import {
  CalendarPlus,
  Download,
  ImageDown,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { DayPlan } from "@/lib/ai/schema";
import { buildTripIcs } from "@/lib/ics";
import { useGenerateTicketImage } from "@/hooks/use-generate-ticket-image";

const WEEKDAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dayDate(startDate: string | null, dayIndex: number) {
  if (!startDate) return null;
  const base = new Date(startDate);
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + dayIndex - 1,
  );
}

/** 导出日历：既支持 .ics 订阅，也支持导出成一张可直接分享的日历长图 */
export function CalendarExportDialog({
  open,
  onOpenChange,
  tripId,
  tripTitle,
  destination,
  startDate,
  dayPlans,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tripId: string;
  tripTitle: string;
  destination: string;
  startDate: string | null;
  dayPlans: DayPlan[];
}) {
  const posterRef = useRef<HTMLDivElement>(null);
  const { saveImage, generating } = useGenerateTicketImage();
  const [icsPending, setIcsPending] = useState(false);

  const dateRange = (() => {
    if (!startDate) return `${dayPlans.length} 天`;
    const first = dayDate(startDate, 1);
    const last = dayDate(startDate, Math.max(dayPlans.length, 1));
    if (!first || !last) return `${dayPlans.length} 天`;
    return `${first.getMonth() + 1}月${first.getDate()}日 - ${last.getMonth() + 1}月${last.getDate()}日`;
  })();

  function downloadIcs() {
    const ics = buildTripIcs({
      tripId,
      title: tripTitle,
      destination,
      startDate,
      dayPlans,
    });
    if (!ics) {
      toast.error("行程还没有出发日期，先补充日期再导出");
      return;
    }

    setIcsPending(true);
    try {
      const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${tripTitle || "行程"}.ics`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success("日历文件已导出，导入后可收到每日提醒");
    } finally {
      setIcsPending(false);
    }
  }

  async function downloadImage() {
    const saved = await saveImage(
      posterRef.current,
      `${tripTitle || "行程"}-行程日历.png`,
      tripTitle,
      {
        success: "日历图片已保存，可直接发给同行的人",
        error: "生成日历图片失败，请稍后重试",
      },
    );
    if (saved) onOpenChange(false);
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarPlus className="h-4 w-4" />
              导出日历
            </DialogTitle>
            <DialogDescription>
              订阅到手机日历，或导出成一张日历长图分享给同行的人。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={downloadIcs}
              disabled={icsPending}
              className="flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors hover:bg-secondary/50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/12 text-violet-500">
                <Download className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">下载 .ics 日历</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  导入系统日历，每天日程自动提醒
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={downloadImage}
              disabled={generating}
              className="flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors hover:bg-secondary/50"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--sky))]/12 text-[hsl(var(--sky))]">
                {generating ? (
                  <Loader2 className="h-[18px] w-[18px] animate-spin" />
                ) : (
                  <ImageDown className="h-[18px] w-[18px]" />
                )}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">生成日历图片</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  导出 PNG 长图，适合发群聊或朋友圈
                </span>
              </span>
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            图片包含标题、日期与每天的行程安排，不包含照片和账本。
          </p>
        </DialogContent>
      </Dialog>

      <div
        aria-hidden
        style={{
          position: "fixed",
          top: 0,
          left: -10000,
          pointerEvents: "none",
          zIndex: -1,
        }}
      >
        <div
          ref={posterRef}
          style={{
            width: 720,
            padding: "48px 52px 40px",
            background: "#f7f2e6",
            color: "#1f2937",
            fontFamily:
              '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontSize: 12,
              letterSpacing: "0.18em",
              color: "#8a7f68",
              textTransform: "uppercase",
            }}
          >
            <span>Bovue · Trip Calendar</span>
            <span>{dayPlans.length} 天</span>
          </div>

          <h1
            style={{
              margin: "14px 0 0",
              fontSize: 34,
              lineHeight: 1.25,
              fontWeight: 700,
              letterSpacing: "-0.01em",
            }}
          >
            {tripTitle}
          </h1>

          <div
            style={{
              marginTop: 10,
              display: "flex",
              gap: 16,
              fontSize: 13,
              color: "#6b6250",
            }}
          >
            <span>{dateRange}</span>
            <span>·</span>
            <span>{destination}</span>
          </div>

          <div
            style={{
              marginTop: 24,
              borderTop: "2px solid #1f2937",
            }}
          />

          <div>
            {dayPlans.map((day) => {
              const date = dayDate(startDate, day.dayIndex);
              return (
                <div
                  key={day.dayIndex}
                  style={{
                    display: "flex",
                    gap: 22,
                    padding: "18px 0",
                    borderBottom: "1px solid rgba(31,41,55,0.16)",
                  }}
                >
                  <div style={{ width: 104, flexShrink: 0 }}>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 20,
                        fontWeight: 700,
                        letterSpacing: "0.02em",
                      }}
                    >
                      D{day.dayIndex}
                    </p>
                    <p
                      style={{
                        margin: "2px 0 0",
                        fontSize: 13,
                        color: "#8a7f68",
                      }}
                    >
                      {date
                        ? `${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${WEEKDAYS[date.getDay()]}`
                        : "待定"}
                    </p>
                    <p
                      style={{
                        margin: "6px 0 0",
                        fontSize: 12,
                        color: "#6b6250",
                        lineHeight: 1.5,
                      }}
                    >
                      {day.theme}
                    </p>
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    {day.timeBlocks.map((block, index) => (
                      <div
                        key={`${block.time}-${index}`}
                        style={{
                          display: "flex",
                          gap: 12,
                          padding: "5px 0",
                          alignItems: "baseline",
                        }}
                      >
                        <span
                          style={{
                            width: 46,
                            flexShrink: 0,
                            fontSize: 12,
                            color: "#8a7f68",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {block.time}
                        </span>
                        <span style={{ minWidth: 0 }}>
                          <span
                            style={{
                              display: "block",
                              fontSize: 14,
                              fontWeight: 600,
                              lineHeight: 1.5,
                            }}
                          >
                            {block.placeName || block.activity}
                          </span>
                          {block.placeName ? (
                            <span
                              style={{
                                display: "block",
                                fontSize: 11,
                                color: "#857a66",
                                lineHeight: 1.5,
                              }}
                            >
                              {block.activity}
                            </span>
                          ) : null}
                        </span>
                      </div>
                    ))}
                    {day.timeBlocks.length === 0 ? (
                      <p style={{ margin: 0, fontSize: 12, color: "#8a7f68" }}>
                        这一天暂无安排
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          <p
            style={{
              margin: "18px 0 0",
              fontSize: 11,
              color: "#8a7f68",
              letterSpacing: "0.04em",
            }}
          >
            由 Bovue AI 旅行规划生成 · 仅含行程安排
          </p>
        </div>
      </div>
    </>
  );
}
