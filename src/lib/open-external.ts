"use client";

import { Capacitor } from "@capacitor/core";

/**
 * 是否运行在 Capacitor 原生壳（Android / iOS）内。
 * Web 部署时恒为 false，可安全在客户端组件里调用。
 */
export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * 打开外部链接。
 *
 * 原生壳里的坑：WebView 会把 http(s) 链接就地加载，用户点一下"导航"
 * 整个 App 就变成高德网页版了，退不回来。Capacitor 约定 `_system`
 * 交由系统浏览器 / 对应 App 处理，因此原生环境必须走这条分支。
 */
export function openExternalUrl(url: string): void {
  if (typeof window === "undefined") return;

  if (isNativeApp()) {
    const opened = window.open(url, "_system");
    if (opened) return;
    window.location.href = url;
    return;
  }

  window.open(url, "_blank", "noopener,noreferrer");
}
