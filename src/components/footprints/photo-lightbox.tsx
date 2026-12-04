"use client";

/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { usePhotoSrc } from "@/components/footprints/checkin-photo";

function LightboxImage({ photo, index }: { photo: string; index: number }) {
  const { src, missing } = usePhotoSrc(photo);

  if (missing) {
    return (
      <div className="rounded-lg bg-white/10 px-8 py-16 text-center text-sm text-white/70">
        这张照片只保存在导入时的设备上
      </div>
    );
  }

  if (!src) {
    return (
      <div className="h-64 w-64 animate-pulse rounded-lg bg-white/10" aria-hidden />
    );
  }

  return (
    <img
      src={src}
      alt={`预览 ${index + 1}`}
      onClick={(event) => event.stopPropagation()}
      className="max-h-[85dvh] max-w-full rounded-lg object-contain shadow-2xl"
    />
  );
}

type PhotoLightboxProps = {
  photos: string[];
  index: number | null;
  onClose: () => void;
  onIndexChange?: (index: number) => void;
};

export function PhotoLightbox({
  photos,
  index,
  onClose,
  onIndexChange,
}: PhotoLightboxProps) {
  const total = photos.length;
  const open = index !== null;
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastSwipeRef = useRef(0);

  const step = useCallback(
    (delta: number) => {
      if (index === null || total === 0) return;
      onIndexChange?.((index + delta + total) % total);
    },
    [index, total, onIndexChange],
  );

  useEffect(() => {
    if (!open) return;

    function handleKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") step(-1);
      if (event.key === "ArrowRight") step(1);
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeydown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeydown);
    };
  }, [open, onClose, step]);

  if (index === null || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="pointer-events-auto fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm sm:p-8"
      onClick={() => {
        // 滑动后立即触发 click 时不关闭
        if (Date.now() - lastSwipeRef.current < 400) return;
        onClose();
      }}
      onTouchStart={(event) => {
        const touch = event.touches[0];
        touchStartRef.current = { x: touch.clientX, y: touch.clientY };
      }}
      onTouchEnd={(event) => {
        const start = touchStartRef.current;
        touchStartRef.current = null;
        if (!start || total <= 1) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return;
        lastSwipeRef.current = Date.now();
        step(dx > 0 ? -1 : 1);
      }}
      role="dialog"
      aria-modal="true"
      aria-label="图片预览"
    >
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
        className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 sm:h-9 sm:w-9"
        aria-label="关闭预览"
      >
        <X className="h-5 w-5" />
      </button>

      {total > 1 ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            step(-1);
          }}
          className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 sm:h-10 sm:w-10 sm:left-6"
          aria-label="上一张"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      ) : null}

      <LightboxImage photo={photos[index]} index={index} />

      {total > 1 ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            step(1);
          }}
          className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 sm:h-10 sm:w-10 sm:right-6"
          aria-label="下一张"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      ) : null}

      {total > 1 ? (
        <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-3 py-1 text-xs tabular-nums text-white/90">
          {index + 1} / {total}
        </p>
      ) : null}
    </div>,
    document.body,
  );
}
