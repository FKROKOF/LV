"use client";

/* eslint-disable @next/next/no-img-element */

import { useState } from "react";
import { Camera, ImageOff, Images, NotebookPen } from "lucide-react";
import { usePhotoSrc } from "@/components/footprints/checkin-photo";
import { PhotoLightbox } from "@/components/footprints/photo-lightbox";
import { formatDate } from "@/lib/format";

export type GalleryCheckIn = {
  id: string;
  placeName: string;
  city: string;
  /** ISO 字符串，展示按打卡时间倒序 */
  date: string;
  notes: string;
  /** 该条打卡的全部照片，第一张作为封面 */
  photos: string[];
};

function GalleryCard({
  item,
  onOpen,
}: {
  item: GalleryCheckIn;
  onOpen: () => void;
}) {
  const cover = item.photos[0];
  const { src, missing } = usePhotoSrc(cover ?? "");

  // 只有心得、没有照片：便签纸样式的手记卡片，不渲染照片区域
  if (item.photos.length === 0) {
    return (
      <article className="mb-3 break-inside-avoid rounded-xl border border-primary/15 bg-card px-3.5 py-3 shadow-[0_12px_30px_-26px_rgba(15,23,42,0.45)] sm:mb-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-medium tracking-[0.08em] text-primary">
            <NotebookPen className="h-3 w-3" />
            拾光手记
          </span>
          <span className="shrink-0 text-[10px] text-muted-foreground/75">
            {formatDate(new Date(item.date))}
          </span>
        </div>
        <h3 className="mt-2 text-sm font-semibold leading-snug text-foreground">
          {item.placeName}
        </h3>
        {item.notes ? (
          <p className="mt-1.5 line-clamp-5 text-xs leading-relaxed text-muted-foreground">
            {item.notes}
          </p>
        ) : null}
      </article>
    );
  }

  const content = (
    <>
      <div className="relative overflow-hidden">
        {src ? (
          <img
            src={src}
            alt={`${item.placeName}打卡照片`}
            loading="lazy"
            decoding="async"
            className="block w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 bg-secondary/70 text-muted-foreground/70">
            <ImageOff className="h-5 w-5" />
            <span className="text-[10px]">
              {missing ? "原图仅保存在导入设备" : "照片加载中"}
            </span>
          </div>
        )}

        {item.photos.length > 1 ? (
          <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
            <Images className="h-3 w-3" />
            {item.photos.length}
          </span>
        ) : null}
      </div>

      <div className="space-y-1.5 p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="truncate text-sm font-medium">{item.placeName}</h3>
          {item.city ? (
            <span className="shrink-0 text-[10px] text-muted-foreground">
              {item.city}
            </span>
          ) : null}
        </div>
        <p className="text-[11px] tracking-wide text-muted-foreground/80">
          {formatDate(new Date(item.date))}
        </p>
        {item.notes ? (
          <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
            {item.notes}
          </p>
        ) : null}
      </div>
    </>
  );

  const className =
    "group mb-3 block w-full break-inside-avoid overflow-hidden rounded-2xl border border-border/60 bg-card/90 text-left shadow-[0_14px_34px_-28px_rgba(15,23,42,0.55)] transition-all duration-300 sm:mb-4";

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`${className} hover:-translate-y-0.5 hover:shadow-[0_22px_44px_-26px_rgba(15,23,42,0.45)]`}
      aria-label={`查看 ${item.placeName} 的 ${item.photos.length} 张照片`}
    >
      {content}
    </button>
  );
}

export function PhotoWall({ checkIns }: { checkIns: GalleryCheckIn[] }) {
  const [lightbox, setLightbox] = useState<{
    photos: string[];
    index: number;
  } | null>(null);

  if (checkIns.length === 0) {
    return (
      <div className="mx-auto mt-4 flex max-w-sm flex-col items-center gap-3 rounded-3xl border border-dashed border-border/70 bg-card/60 px-6 py-16 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
          <Camera className="h-5 w-5" />
        </span>
        <div>
          <p className="text-sm font-medium">照片墙还空着</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            还没有留下光影印记，快去打卡吧
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <p className="text-[11px] tracking-[0.08em] text-muted-foreground/75">
        共 {checkIns.length} 条打卡回忆 · 按打卡时间倒序
      </p>

      {/* 纯 CSS columns 实现瀑布流：先按列填充，无需第三方布局库 */}
      <div className="mt-3 columns-2 gap-3 sm:gap-4 lg:columns-3 xl:columns-4">
        {checkIns.map((item) => (
          <GalleryCard
            key={item.id}
            item={item}
            onOpen={() => setLightbox({ photos: item.photos, index: 0 })}
          />
        ))}
      </div>

      <PhotoLightbox
        photos={lightbox?.photos ?? []}
        index={lightbox ? lightbox.index : null}
        onClose={() => setLightbox(null)}
        onIndexChange={(index) =>
          setLightbox((prev) => (prev ? { ...prev, index } : prev))
        }
      />
    </>
  );
}
