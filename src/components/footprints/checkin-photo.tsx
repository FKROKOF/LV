"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { getPhotoBlob } from "@/lib/photo-store";
import { cn } from "@/lib/utils";

// 网络 URL、data URL、站内相对路径（如 /memories/xx.jpg）直接使用，其余视为 IndexedDB Key
const REMOTE_PHOTO = /^(data:|https?:\/\/|\/(?!\/))/i;

export function isStoredPhotoKey(value: string) {
  return value.startsWith("photo_");
}

/**
 * 照片地址解析：网络 / data URL 直接使用，IndexedDB Key 读取 Blob 后生成 objectURL。
 */
export function usePhotoSrc(value: string) {
  const remote = REMOTE_PHOTO.test(value);
  const [src, setSrc] = useState<string | null>(remote ? value : null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (remote) {
      setSrc(value);
      setMissing(false);
      return;
    }

    let active = true;
    let objectUrl: string | null = null;

    getPhotoBlob(value)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setMissing(true);
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {
        if (active) setMissing(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [value, remote]);

  return { src, missing };
}

/**
 * 打卡照片缩略图：兼容网络 URL 与 IndexedDB Key；本机没有原图时显示占位。
 */
export function CheckInPhoto({
  photo,
  alt,
  className,
  missingClassName,
}: {
  photo: string;
  alt: string;
  className?: string;
  missingClassName?: string;
}) {
  const { src, missing } = usePhotoSrc(photo);

  if (missing) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-secondary px-2 text-center text-[10px] leading-tight text-muted-foreground",
          className,
          missingClassName,
        )}
      >
        照片不在本机
      </div>
    );
  }

  if (!src) {
    return (
      <div
        className={cn("animate-pulse bg-secondary", className, missingClassName)}
        aria-hidden
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={className}
    />
  );
}
