"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  Crop,
  ImagePlus,
  Info,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageBackdrop } from "@/components/layout/page-backdrop";
import { usePhotoImport } from "@/hooks/use-photo-import";
import { usePhotoSrc } from "@/components/footprints/checkin-photo";
import {
  CityTicketCard,
  TicketCoverArt,
} from "@/components/tickets/city-ticket-card";
import {
  TICKET_COLORS,
  TICKET_TEMPLATES,
  formatTicketRange,
  getTicketPalette,
  getTicketTemplate,
  type TicketColorKey,
  type TicketTemplate,
} from "@/components/tickets/ticket-styles";
import type { TicketView } from "@/components/tickets/types";

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="surface-card p-4 sm:p-5">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="section-title">{title}</h2>
        {hint ? (
          <span className="truncate text-[11px] text-muted-foreground">{hint}</span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function ResetButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label="恢复默认"
      title="恢复默认真实数据"
      className={cn(
        "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors sm:h-8 sm:w-8",
        disabled
          ? "cursor-default opacity-30"
          : "hover:bg-accent hover:text-foreground active:scale-95",
      )}
    >
      <RotateCcw className="h-3.5 w-3.5" />
    </button>
  );
}

/** IndexedDB 封面：读不到原图时静默回退到 CSS 渐变 */
function StoredCoverImage({
  photoKey,
  alt,
}: {
  photoKey: string;
  alt: string;
}) {
  const { src } = usePhotoSrc(photoKey);
  if (!src) return null;
  return (
    <img
      src={src}
      alt={alt}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

/**
 * 票根编辑页：读取真实聚合数据 + 已保存票面设置，
 * 保存时只写入 CityTicket 的展示字段，不改动 CheckIn。
 */
export function TicketEditor({
  ticket,
  real,
  photoKeys,
}: {
  ticket: TicketView;
  real: {
    photoCount: number;
    distanceKm: number;
    startDate: string;
    endDate: string;
  };
  photoKeys: string[];
}) {
  const router = useRouter();
  const importInputRef = useRef<HTMLInputElement>(null);
  const { importFiles, processing, photos } = usePhotoImport({ requireGps: false });

  const [coverKey, setCoverKey] = useState(ticket.coverPhotoUrl);
  const [extraKeys, setExtraKeys] = useState<string[]>([]);
  const [photoCount, setPhotoCount] = useState(String(ticket.totalPhotos));
  const [distanceInput, setDistanceInput] = useState(ticket.distanceKm.toFixed(1));
  const [unit, setUnit] = useState<"km" | "mi">("km");
  const [startDate, setStartDate] = useState(ticket.firstVisitDate);
  const [endDate, setEndDate] = useState(ticket.lastVisitDate);
  const [startDateDirty, setStartDateDirty] = useState(false);
  const [endDateDirty, setEndDateDirty] = useState(false);
  const [template, setTemplate] = useState<TicketTemplate>(ticket.templateStyle);
  const [themeColor, setThemeColor] = useState<TicketColorKey>(ticket.themeColor);
  const [saving, setSaving] = useState(false);

  // 从相册导入的新照片直接加入封面候选，并自动选中第一张
  useEffect(() => {
    if (photos.length === 0) return;
    setExtraKeys((prev) =>
      Array.from(new Set([...photos.map((photo) => photo.localDbKey), ...prev])),
    );
    setCoverKey(photos[photos.length - 1].localDbKey);
  }, [photos]);

  const coverOptions = Array.from(new Set([...photoKeys, ...extraKeys]));

  const parsedDistance =
    distanceInput.trim() === "" ? null : Number(distanceInput);
  const distanceKm =
    parsedDistance !== null && Number.isFinite(parsedDistance)
      ? unit === "km"
        ? parsedDistance
        : parsedDistance / 0.621371
      : real.distanceKm;

  const parsedPhotos = photoCount.trim() === "" ? null : Number(photoCount);
  const displayPhotos =
    parsedPhotos !== null && Number.isFinite(parsedPhotos) && parsedPhotos >= 0
      ? Math.round(parsedPhotos)
      : real.photoCount;

  const photoDirty = displayPhotos !== real.photoCount;
  const distanceDirty = Math.abs(distanceKm - real.distanceKm) > 0.05;
  const hasDateOverrides =
    startDate !== real.startDate || endDate !== real.endDate;

  const previewTicket: TicketView = {
    ...ticket,
    coverPhotoUrl: coverKey,
    firstVisitDate: startDate,
    lastVisitDate: endDate,
    totalPhotos: displayPhotos,
    distanceKm,
    templateStyle: template,
    themeColor,
  };

  function switchUnit(next: "km" | "mi") {
    if (next === unit) return;
    const value = distanceInput.trim() === "" ? null : Number(distanceInput);
    if (value !== null && Number.isFinite(value)) {
      setDistanceInput(
        (next === "mi" ? value * 0.621371 : value / 0.621371).toFixed(1),
      );
    }
    setUnit(next);
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    try {
      const response = await fetch("/api/tickets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cityName: ticket.cityName,
          notes: ticket.notes,
          coverPhotoUrl: coverKey || null,
          customPhotoCount: photoDirty ? displayPhotos : null,
          customDistance: distanceDirty ? distanceKm : null,
          ...(startDateDirty
            ? {
                customStartDate:
                  startDate === real.startDate ? null : startDate,
              }
            : {}),
          ...(endDateDirty
            ? { customEndDate: endDate === real.endDate ? null : endDate }
            : {}),
          templateStyle: template,
          themeColor,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "票根保存失败");
      }
      toast.success("票根草稿已保存");
      router.push("/footprints?view=tickets");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "票根保存失败，请稍后重试",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative isolate min-h-[calc(100dvh-4rem)]">
      <PageBackdrop variant="mist" />

      <header className="sticky top-0 z-30 border-b border-border/50 bg-background/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-2xl items-center px-3">
          <Link
            href="/footprints?view=tickets"
            aria-label="返回票根集"
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:h-9 sm:w-9"
          >
            <ChevronLeft className="h-5 w-5" />
          </Link>
          <h1 className="flex-1 text-center text-base font-semibold tracking-tight">
            编辑票根
          </h1>
          <span className="h-11 w-11 sm:h-9 sm:w-9" aria-hidden />
        </div>
      </header>

      <div className="mx-auto w-full max-w-2xl px-4 pb-10">
        <div className="flex flex-col items-center gap-2 pt-4">
          <CityTicketCard
            ticket={previewTicket}
            template={template}
            themeColor={themeColor}
            distanceUnit={unit}
            compact
            className="max-w-[300px]"
          />
          <p className="text-[11px] text-muted-foreground">
            {ticket.cityName} · 实时预览 · {getTicketTemplate(template).label} /{" "}
            {getTicketPalette(themeColor).label}
          </p>
        </div>

        <div className="mt-5 space-y-4">
          <Section title="封面照片" hint="点击缩略图快速切换">
            <div className="relative overflow-hidden rounded-2xl border border-border/60">
              <div className="relative h-44 w-full sm:h-52">
                <TicketCoverArt gradient={ticket.coverGradient} />
                {coverKey ? (
                  <StoredCoverImage photoKey={coverKey} alt="票根封面预览" />
                ) : null}
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />
              <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                <span className="rounded-full bg-black/45 px-2.5 py-1 text-[10px] text-white/90 backdrop-blur">
                  object-fit: cover
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="h-11 bg-white/90 text-foreground shadow-none hover:bg-white sm:h-8"
                    disabled={processing}
                    onClick={() => importInputRef.current?.click()}
                  >
                    {processing ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    {processing ? "导入中" : "更换"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-11 bg-white/90 text-foreground shadow-none hover:bg-white sm:h-8"
                    onClick={() =>
                      toast("当前以居中裁切适配，后续可接入高级裁切库")
                    }
                  >
                    <Crop className="h-3.5 w-3.5" />
                    裁切
                  </Button>
                </div>
              </div>
            </div>

            <input
              ref={importInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(event) => {
                const files = event.target.files;
                if (files?.length) void importFiles(files);
                event.target.value = "";
              }}
            />

            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCoverKey("")}
                aria-pressed={coverKey === ""}
                className={cn(
                  "relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all",
                  coverKey === ""
                    ? "border-primary"
                    : "border-transparent opacity-75 hover:opacity-100",
                )}
              >
                <TicketCoverArt gradient={ticket.coverGradient} />
                {coverKey === "" ? (
                  <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                ) : null}
                <span className="absolute inset-x-0 bottom-0 bg-black/45 py-0.5 text-[9px] text-white">
                  默认
                </span>
              </button>

              {coverOptions.map((key, index) => {
                const active = coverKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCoverKey(key)}
                    aria-pressed={active}
                    className={cn(
                      "relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all",
                      active
                        ? "border-primary"
                        : "border-transparent opacity-75 hover:opacity-100",
                    )}
                  >
                    <TicketCoverArt gradient={ticket.coverGradient} />
                    <StoredCoverImage photoKey={key} alt={`封面候选 ${index + 1}`} />
                    {active ? (
                      <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    ) : null}
                    <span className="absolute inset-x-0 bottom-0 bg-black/45 py-0.5 text-[9px] text-white">
                      照片 {index + 1}
                    </span>
                  </button>
                );
              })}

              {processing ? (
                <span className="flex h-16 w-20 shrink-0 items-center justify-center rounded-xl border border-dashed border-border/70 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </span>
              ) : null}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              可从该城市已上传的照片中选取，也可点击「更换」从相册导入；本地照片以 IndexedDB Key 保存，导出分享时不会产生跨域问题。
            </p>
          </Section>

          <Section title="展示数据" hint="仅覆盖票面">
            <div className="divide-y divide-border/60">
              <div className="flex items-center justify-between gap-3 pb-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">照片数量</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    真实照片 {real.photoCount} 张
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <div className="relative">
                    <Input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={photoCount}
                      onChange={(event) => setPhotoCount(event.target.value)}
                      className="h-10 w-24 pr-8 text-right tabular-nums"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      张
                    </span>
                  </div>
                  <ResetButton
                    onClick={() => setPhotoCount(String(real.photoCount))}
                    disabled={!photoDirty}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">旅行距离</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    真实里程 {real.distanceKm.toFixed(1)} km
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Input
                    type="number"
                    step="0.1"
                    inputMode="decimal"
                    value={distanceInput}
                    onChange={(event) => setDistanceInput(event.target.value)}
                    className="h-10 w-20 text-right tabular-nums"
                  />
                  <div className="flex rounded-full border border-border/70 bg-secondary/60 p-0.5">
                    {(["km", "mi"] as const).map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => switchUnit(item)}
                        className={cn(
                          "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                          unit === item
                            ? "bg-card text-foreground shadow-sm"
                            : "text-muted-foreground",
                        )}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  <ResetButton
                    onClick={() => {
                      setDistanceInput(real.distanceKm.toFixed(1));
                      setUnit("km");
                    }}
                    disabled={!distanceDirty}
                  />
                </div>
              </div>

              <div className="pt-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">旅行日期</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      真实日期 {formatTicketRange(real.startDate, real.endDate)}
                    </p>
                  </div>
                  <ResetButton
                    onClick={() => {
                      setStartDate(real.startDate);
                      setEndDate(real.endDate);
                      setStartDateDirty(true);
                      setEndDateDirty(true);
                    }}
                    disabled={!hasDateOverrides}
                  />
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <div className="relative">
                    <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      type="date"
                      value={startDate}
                      max={endDate || undefined}
                      onChange={(event) => {
                        setStartDate(event.target.value);
                        setStartDateDirty(true);
                      }}
                      aria-label="出发日期"
                      className="h-10 pl-9 text-[13px]"
                    />
                  </div>
                  <div className="relative">
                    <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      type="date"
                      value={endDate}
                      min={startDate || undefined}
                      onChange={(event) => {
                        setEndDate(event.target.value);
                        setEndDateDirty(true);
                      }}
                      aria-label="结束日期"
                      className="h-10 pl-9 text-[13px]"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-2xl border border-[hsl(var(--sun)/0.35)] bg-[hsl(var(--sun)/0.12)] px-3 py-2.5 text-[11px] leading-relaxed text-[hsl(35_55%_32%)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>
                以上修改仅影响票根展示，不会改变 App 内真实照片、距离或旅行记录。
              </p>
            </div>
          </Section>

          <Section title="票根模板" hint={getTicketTemplate(template).label}>
            <div className="grid grid-cols-3 gap-2">
              {TICKET_TEMPLATES.map((item) => {
                const active = template === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTemplate(item.id)}
                    aria-pressed={active}
                    className={cn(
                      "rounded-2xl border p-2 text-left transition-all",
                      active
                        ? "border-primary/50 bg-primary/[0.06] ring-1 ring-primary/15"
                        : "border-border/60 bg-card hover:border-primary/25",
                    )}
                  >
                    <div
                      className={cn(
                        "relative h-16 w-full overflow-hidden",
                        item.previewClass,
                      )}
                    >
                      <span className="absolute inset-x-2 top-2 h-1.5 rounded-full bg-white/30" />
                      <span className="absolute inset-x-2 top-5 h-1 w-2/3 rounded-full bg-white/20" />
                      <span className="absolute bottom-2 left-2 h-4 w-9 rounded-sm bg-white/25" />
                    </div>
                    <p className="mt-2 truncate text-xs font-medium">
                      {item.label}
                    </p>
                    <p className="mt-0.5 line-clamp-2 min-h-[2.4em] text-[10px] leading-snug text-muted-foreground">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </Section>

          <Section title="主题颜色" hint={getTicketPalette(themeColor).label}>
            <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
              {TICKET_COLORS.map((color) => {
                const active = themeColor === color.id;
                return (
                  <button
                    key={color.id}
                    type="button"
                    onClick={() => setThemeColor(color.id)}
                    aria-pressed={active}
                    className="group flex flex-col items-center gap-1.5"
                  >
                    <span
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition-all",
                        active
                          ? "scale-105 ring-2 ring-primary"
                          : "ring-1 ring-black/5 group-hover:scale-105",
                      )}
                      style={{ backgroundColor: color.bg }}
                    >
                      {active ? (
                        <Check className="h-4 w-4" style={{ color: color.ink }} />
                      ) : (
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: color.accent }}
                        />
                      )}
                    </span>
                    <span
                      className={cn(
                        "text-[10px]",
                        active
                          ? "font-medium text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {color.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>

          <div className="pt-2">
            <Button
              type="button"
              size="lg"
              className="h-12 w-full rounded-2xl text-sm"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  保存中…
                </>
              ) : (
                "保存草稿"
              )}
            </Button>
            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              草稿只保存票面样式；真实照片与打卡记录不会被修改。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
