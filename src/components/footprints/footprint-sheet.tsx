"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Images, MapPin, Quote, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPhotoBlob } from "@/lib/photo-store";
import {
  TRANSPORT_META,
  type FootprintPlace,
} from "@/components/footprints/types";

function PhotoTile({ photoKey }: { photoKey: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    getPhotoBlob(photoKey)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setMissing(true);
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setMissing(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [photoKey]);

  if (missing) {
    return (
      <div className="mb-2 flex h-24 break-inside-avoid items-center justify-center rounded-lg bg-secondary px-2 text-center text-[11px] text-muted-foreground">
        照片仅存于导入设备
      </div>
    );
  }

  if (!url) {
    return <div className="mb-2 h-28 break-inside-avoid animate-pulse rounded-lg bg-secondary" />;
  }

  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      className="mb-2 w-full break-inside-avoid rounded-lg object-cover"
    />
  );
}

export function FootprintSheet({
  place,
  onClose,
}: {
  place: FootprintPlace | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!place) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [place, onClose]);

  if (!place) return null;

  const transport = TRANSPORT_META[place.transportMode];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="关闭"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-sm"
      />

      <div className="fp-sheet relative z-10 flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-2xl border bg-background shadow-2xl sm:max-w-lg sm:rounded-2xl">
        <div className="flex items-start gap-3 border-b px-5 pb-4 pt-3">
          <div className="min-w-0 flex-1">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden" />
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-semibold">{place.name}</h2>
              {place.photoCount > 0 ? (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground">
                  {place.photoCount} 张照片
                </span>
              ) : null}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5" />
                {place.dateLabel}
              </span>
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {place.tripTitle}
              </span>
              {transport ? (
                <span className="flex items-center gap-1">
                  {transport.emoji}
                  {transport.label}
                </span>
              ) : null}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭抽屉"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          {place.photoCount > 0 ? (
            <section>
              <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-medium">
                <Images className="h-4 w-4 text-primary" />
                照片瀑布流
                <span className="text-xs font-normal text-muted-foreground">
                  {place.photoCount} 张
                </span>
              </h3>
              <div className="columns-2 gap-2 sm:columns-3">
                {place.photoKeys.map((key) => (
                  <PhotoTile key={key} photoKey={key} />
                ))}
              </div>
            </section>
          ) : null}

          {place.notes.length > 0 ? (
            <section className={place.photoCount > 0 ? "mt-5" : ""}>
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-medium">
                <Quote className="h-4 w-4 text-primary" />
                打卡心得
              </h3>
              <div className="space-y-2">
                {place.notes.map((note, index) => (
                  <p
                    key={`${place.id}-note-${index}`}
                    className="rounded-lg bg-secondary/70 px-3 py-2 text-sm leading-relaxed text-foreground/90"
                  >
                    {note}
                  </p>
                ))}
              </div>
            </section>
          ) : null}

          {place.photoCount === 0 && place.notes.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              这个足迹点还没有照片和心得
            </p>
          ) : null}

          <Button asChild variant="outline" className="mt-5 w-full">
            <Link href={`/footprints/${place.tripId}`}>
              查看该行程的打卡详情
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
