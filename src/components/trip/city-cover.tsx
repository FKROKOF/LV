"use client";

import { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { resolveDestinationCover } from "@/lib/cover-resolve";

/** 图一（TripCard 头部）同款封面渐变遮罩：左暗右亮，保证白字可读 */
export const CITY_COVER_OVERLAY =
  "bg-gradient-to-r from-[#0B1220]/55 via-[#0B1220]/25 to-[#0B1220]/10";

/**
 * 目的地城市封面：按城市 / 省份解析 public/covers 下的本地静态图，
 * 加载失败时返回 null，由调用方回退到渐变背景。
 *
 * 行程卡片、首页行程列表、行程详情概览共用，保证「对应地点显示对应地方图片」。
 */
export function useCityCover(destination: string) {
  const resolved = resolveDestinationCover(destination);
  const [failed, setFailed] = useState(false);

  return {
    src: failed ? null : resolved,
    onError: () => setFailed(true),
  };
}

/** 城市封面底图 + 渐变遮罩，需放在 relative 且 overflow-hidden 的容器内 */
export function CityCoverBackdrop({
  src,
  destination,
  sizes,
  priority,
  imageClassName,
  overlayClassName,
  onError,
}: {
  src: string | null;
  destination: string;
  sizes: string;
  priority?: boolean;
  imageClassName?: string;
  overlayClassName?: string;
  onError?: () => void;
}) {
  if (!src) return null;

  return (
    <>
      <Image
        src={src}
        alt={`${destination}城市地标风景`}
        fill
        sizes={sizes}
        priority={priority}
        className={cn(
          "object-cover transition-transform duration-300",
          imageClassName,
        )}
        onError={onError}
      />
      <div
        className={cn(
          "pointer-events-none absolute inset-0",
          overlayClassName ?? CITY_COVER_OVERLAY,
        )}
        aria-hidden
      />
    </>
  );
}
