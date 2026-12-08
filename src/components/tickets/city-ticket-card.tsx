"use client";

/* eslint-disable @next/next/no-img-element */

import { type CSSProperties } from "react";
import { TrainFront } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePhotoSrc } from "@/components/footprints/checkin-photo";
import {
  formatTicketRange,
  getTicketPalette,
  getTicketTemplate,
  ticketBarcodeGradient,
  type TicketColorKey,
  type TicketTemplate,
} from "@/components/tickets/ticket-styles";
import type { TicketView } from "@/components/tickets/types";

/** 纯 CSS 城市封面：渐变天空 + 光晕 + 双层山影，无外部图片依赖 */
export function TicketCoverArt({ gradient }: { gradient: string }) {
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ backgroundImage: gradient }}
      aria-hidden
    >
      <div
        className="absolute -right-10 -top-12 h-40 w-40 rounded-full"
        style={{
          backgroundImage:
            "radial-gradient(circle, rgba(255,255,255,0.32) 0%, rgba(255,255,255,0.12) 42%, transparent 70%)",
        }}
      />
      <div className="absolute right-7 top-7 h-10 w-10 rounded-full bg-white/55" />
      <div
        className="absolute inset-x-0 bottom-0 h-[54%] bg-black/20"
        style={{
          clipPath:
            "polygon(0 100%, 0 62%, 16% 44%, 32% 60%, 48% 34%, 64% 56%, 80% 40%, 100% 58%, 100% 100%)",
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-[36%] bg-black/30"
        style={{
          clipPath:
            "polygon(0 100%, 0 72%, 20% 56%, 38% 72%, 56% 50%, 74% 68%, 100% 48%, 100% 100%)",
        }}
      />
      <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/35 to-transparent" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_28%_18%,rgba(255,255,255,0.2),transparent_58%)]" />
      <div
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            "repeating-linear-gradient(115deg, rgba(255,255,255,0.05) 0 1px, transparent 1px 3px)",
        }}
      />
    </div>
  );
}

function MetaItem({
  label,
  value,
  compact,
}: {
  label: string;
  value: string;
  compact?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[9px] tracking-[0.16em] opacity-45">{label}</span>
      <span
        className={cn(
          "truncate font-semibold tabular-nums",
          compact ? "text-xs" : "text-[13px]",
        )}
      >
        {value}
      </span>
    </div>
  );
}

/**
 * 城市票根卡片（纯展示组件）。
 * 左右半圆缺口用 CSS mask 实现，条形码为 repeating-linear-gradient，
 * 所有颜色来自 themeColor，便于编辑页实时预览。
 */
export function CityTicketCard({
  ticket,
  template,
  themeColor,
  distanceUnit = "km",
  compact = false,
  flat = false,
  className,
}: {
  ticket: TicketView;
  template?: TicketTemplate;
  themeColor?: TicketColorKey;
  distanceUnit?: "km" | "mi";
  compact?: boolean;
  /** 轮播滑动中去掉 drop-shadow，避免每帧重新栅格化导致掉帧 */
  flat?: boolean;
  className?: string;
}) {
  const { src: coverSrc } = usePhotoSrc(ticket.coverPhotoUrl);
  const palette = getTicketPalette(themeColor ?? ticket.themeColor);
  const templateMeta = getTicketTemplate(template ?? ticket.templateStyle);
  const coverHeight = compact ? "150px" : "204px";
  const isVintage = templateMeta.id === "vintage";
  const isCloud = templateMeta.id === "cloud";
  const shownDistance =
    distanceUnit === "mi" ? ticket.distanceKm * 0.621371 : ticket.distanceKm;

  return (
    <div
      className={cn("relative w-full", className)}
      style={{
        // 用内联样式而不是两个 filter 工具类，避免 Tailwind 生成顺序导致 none 永远覆盖 drop-shadow
        filter: flat
          ? "none"
          : compact
            ? "drop-shadow(0 16px 28px rgba(15,23,42,0.24))"
            : "drop-shadow(0 26px 44px rgba(15,23,42,0.32))",
      }}
    >
      <div
        className={cn(
          "ticket-notch relative flex w-full flex-col overflow-hidden",
          templateMeta.radius,
        )}
        style={
          {
            "--ticket-notch-top": coverHeight,
            backgroundColor: palette.bg,
          } as CSSProperties
        }
      >
        {/* 封面：真实照片 + 纯 CSS 渐变兜底 */}
        <div
          className="relative w-full shrink-0 overflow-hidden"
          style={{ height: coverHeight }}
        >
          <TicketCoverArt gradient={ticket.coverGradient} />
          {coverSrc ? (
            <img
              src={coverSrc}
              alt={`${ticket.cityName} 封面`}
              className={cn(
                "absolute inset-0 h-full w-full object-cover",
                isVintage && "sepia-[0.16] saturate-[0.88]",
                isCloud && "saturate-[1.05]",
              )}
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/0 to-black/55" />

          <div className="absolute inset-x-4 top-4 flex items-center justify-between gap-2 text-white">
            <span className="rounded-full border border-white/25 bg-black/35 px-2.5 py-1 text-[10px] tracking-[0.16em]">
              {ticket.region}
            </span>
            <span className="rounded-full border border-white/20 bg-black/30 px-2.5 py-1 text-[10px] tracking-[0.12em] text-white/85">
              {templateMeta.label}
            </span>
          </div>

          {isCloud ? (
            <div
              className="pointer-events-none absolute inset-0 opacity-70"
              style={{
                backgroundImage: `radial-gradient(140px 90px at 82% 18%, ${palette.accent}55, transparent 70%)`,
              }}
              aria-hidden
            />
          ) : null}
        </div>

        {/* 票面信息 */}
        <div
          className="relative px-5 pb-5 pt-4"
          style={{ color: palette.ink }}
        >
          {isCloud ? (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage: `linear-gradient(180deg, ${palette.accent}14, transparent 42%)`,
              }}
              aria-hidden
            />
          ) : null}
          {isVintage ? (
            <div className="ticket-vintage-grain pointer-events-none absolute inset-0" aria-hidden />
          ) : null}
          {isVintage ? (
            <span className="pointer-events-none absolute inset-[7px] rounded-[8px] border border-dashed border-white/15" aria-hidden />
          ) : null}

          <div className="relative">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p
                  className={cn(
                    "truncate font-black leading-none tracking-[0.16em]",
                    compact ? "text-xl" : "text-[27px]",
                    isVintage && "font-serif tracking-[0.2em]",
                  )}
                >
                  {ticket.cityPinyin}
                </p>
                <p className="mt-2 text-[11px] tracking-[0.08em] opacity-60">
                  {ticket.cityName} · {ticket.country}
                </p>
              </div>
              <span
                className={cn(
                  "flex shrink-0 items-center justify-center rounded-full",
                  compact ? "h-8 w-8" : "h-9 w-9",
                )}
                style={{
                  backgroundColor: `${palette.accent}26`,
                  color: palette.accent,
                }}
              >
                <TrainFront className="h-4 w-4" />
              </span>
            </div>

            <div
              className="my-4 border-t border-dashed"
              style={{ borderColor: `${palette.ink}30` }}
            />

            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[9px] tracking-[0.2em] opacity-45">
                  TRAVEL DATE
                </p>
                <p
                  className={cn(
                    "mt-1 truncate font-semibold tabular-nums",
                    compact ? "text-sm" : "text-base",
                  )}
                >
                  {formatTicketRange(ticket.firstVisitDate, ticket.lastVisitDate)}
                </p>
              </div>
              <span className="shrink-0 text-[9px] tracking-[0.16em] opacity-40">
                {ticket.cityPinyin.slice(0, 3)}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <MetaItem
                label="里程"
                value={`${shownDistance.toFixed(1)} ${distanceUnit}`}
                compact={compact}
              />
              <MetaItem
                label="打卡站点"
                value={String(ticket.totalCheckIns)}
                compact={compact}
              />
              <MetaItem
                label="照片"
                value={String(ticket.totalPhotos)}
                compact={compact}
              />
            </div>

            <div className="mt-4 flex items-end justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div
                  className={cn(
                    "w-full max-w-[150px] rounded-[2px] opacity-70",
                    compact ? "h-6" : "h-8",
                  )}
                  style={{
                    backgroundImage: ticketBarcodeGradient(palette.ink),
                  }}
                  aria-hidden
                />
                <p className="mt-1.5 text-[8px] tracking-[0.3em] opacity-40">
                  BOVUE · CITY TICKET
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[8px] tracking-[0.26em] opacity-40">NO.</p>
                <p className="font-mono text-[11px] tracking-[0.14em]">
                  {ticket.ticketNo.replace(/^no\.\s*/i, "")}
                </p>
              </div>
            </div>

            <p
              className={cn(
                "relative mt-3 line-clamp-2 min-h-[2.4em] font-serif text-[11px] italic leading-relaxed opacity-70",
                compact && "text-[10px]",
              )}
            >
              “{ticket.notes}”
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
