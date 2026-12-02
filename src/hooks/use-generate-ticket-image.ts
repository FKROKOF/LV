"use client";

import { useCallback, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";

/**
 * 票根图片生成与导出。
 * 纯展示组件只负责 DOM，导出逻辑集中在这里：
 * - Web：html-to-image 生成 PNG，下载或调用系统分享
 * - 原生：Base64 写入 Capacitor 缓存目录，再唤起系统分享面板保存 / 分享
 */

async function waitForImages(node: HTMLElement) {
  const images = Array.from(node.querySelectorAll("img"));
  await Promise.all(
    images.map((image) => {
      if (image.complete) return Promise.resolve();
      return new Promise<void>((resolve) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => resolve(), { once: true });
      });
    }),
  );
}

function triggerDownload(dataUrl: string, fileName: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function isCancelled(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /cancel|abort/i.test(message);
}

async function shareNative(dataUrl: string, fileName: string, title: string) {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([
    import("@capacitor/filesystem"),
    import("@capacitor/share"),
  ]);

  const base64 = dataUrl.split(",")[1] ?? "";
  const path = `bovue-tickets/${fileName}`;

  await Filesystem.writeFile({
    path,
    data: base64,
    directory: Directory.Cache,
    recursive: true,
  });
  const { uri } = await Filesystem.getUri({
    path,
    directory: Directory.Cache,
  });

  await Share.share({
    title,
    text: "来自 Bovue 的城市票根",
    files: [uri],
    dialogTitle: title,
  });
}

export function useGenerateTicketImage() {
  const [generating, setGenerating] = useState(false);
  const runningRef = useRef(false);

  const renderPng = useCallback(async (node: HTMLElement) => {
    await waitForImages(node);
    if (typeof document !== "undefined" && document.fonts?.ready) {
      await document.fonts.ready;
    }

    const { toPng } = await import("html-to-image");
    return toPng(node, {
      cacheBust: true,
      pixelRatio: Math.min(3, Math.max(2, window.devicePixelRatio || 2)),
    });
  }, []);

  const saveImage = useCallback(
    async (
      node: HTMLElement | null,
      fileName: string,
      title: string,
      messages?: { success?: string; error?: string },
    ) => {
      if (!node || runningRef.current) return false;
      runningRef.current = true;
      setGenerating(true);
      try {
        const dataUrl = await renderPng(node);
        if (Capacitor.isNativePlatform()) {
          await shareNative(dataUrl, fileName, `${title} · 保存`);
          toast.success("已打开系统面板，可保存到相册");
        } else {
          triggerDownload(dataUrl, fileName);
          toast.success(messages?.success ?? "票根图片已保存");
        }
        return true;
      } catch (error) {
        if (!isCancelled(error)) {
          toast.error(messages?.error ?? "生成票根图片失败，请稍后重试");
        }
        return false;
      } finally {
        runningRef.current = false;
        setGenerating(false);
      }
    },
    [renderPng],
  );

  const shareImage = useCallback(
    async (node: HTMLElement | null, fileName: string, title: string) => {
      if (!node || runningRef.current) return;
      runningRef.current = true;
      setGenerating(true);
      try {
        const dataUrl = await renderPng(node);

        if (Capacitor.isNativePlatform()) {
          await shareNative(dataUrl, fileName, title);
          return;
        }

        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], fileName, { type: "image/png" });
        const shareData: ShareData = { files: [file], title };

        if (navigator.share && navigator.canShare?.(shareData)) {
          await navigator.share(shareData);
          return;
        }

        triggerDownload(dataUrl, fileName);
        toast.info("当前浏览器不支持直接分享，已保存图片");
      } catch (error) {
        if (!isCancelled(error)) {
          toast.error("分享票根失败，请稍后重试");
        }
      } finally {
        runningRef.current = false;
        setGenerating(false);
      }
    },
    [renderPng],
  );

  return { generating, saveImage, shareImage };
}
