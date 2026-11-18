"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";

/**
 * 原生壳桥接：仅在 Capacitor 原生环境中生效，Web 端为空实现。
 * 目前负责 Android 物理返回键，避免默认直接退出应用。
 */
export function NativeBridge() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let disposed = false;
    let remove: (() => void) | undefined;

    App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
        return;
      }
      if (Capacitor.getPlatform() === "android") {
        App.exitApp();
      }
    }).then((handle) => {
      if (disposed) handle.remove();
      else remove = () => handle.remove();
    });

    return () => {
      disposed = true;
      remove?.();
    };
  }, []);

  return null;
}
