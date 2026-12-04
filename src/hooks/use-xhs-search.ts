"use client";

import { useCallback } from "react";
import { Capacitor } from "@capacitor/core";

const XHS_WEB_SEARCH_URL = "https://www.xiaohongshu.com/search_result?keyword=";
const XHS_APP_SCHEME = "xhsdiscover://search/result?keyword=";

/** 唤起失败后的等待时间：1.5 秒内页面没有失焦，就认为没有安装小红书 */
const WAKE_UP_FALLBACK_DELAY = 1500;

export type XhsSearchInput = {
  /** 目的地城市，用于生成更精准的搜索词 */
  city: string;
  /** 地点名称，如「李子坝轻轨站」 */
  placeName: string;
  /** 地点类别：food 会使用「探店」，其余使用「攻略」 */
  category?: string;
};

export type XhsSearchMode = "web" | "native";

export type XhsSearchResult = {
  keyword: string;
  webUrl: string;
  mode: XhsSearchMode;
};

/**
 * 生成小红书搜索词：
 * - 餐饮：城市 地点名称 探店
 * - 其他（景点/住宿/交通）：城市 地点名称 攻略
 */
export function buildXhsKeyword({
  city,
  placeName,
  category,
}: XhsSearchInput): string {
  const prefix = [city?.trim(), placeName?.trim()].filter(Boolean).join(" ");
  const suffix = category === "food" ? "探店" : "攻略";
  return `${prefix} ${suffix}`.trim();
}

function openWebSearch(webUrl: string) {
  if (Capacitor.isNativePlatform()) {
    // Capacitor 中 _system 会把链接交给系统浏览器，避免覆盖 App 内的 WebView
    window.open(webUrl, "_system");
    return;
  }
  window.open(webUrl, "_blank", "noopener,noreferrer");
}

function openNativeApp(scheme: string, webUrl: string) {
  let settled = false;
  let timer: number | undefined;

  const cleanup = () => {
    if (timer) {
      window.clearTimeout(timer);
      timer = undefined;
    }
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  };

  const handleVisibilityChange = () => {
    if (document.hidden) {
      // 页面失焦说明小红书已被成功唤起，无需降级
      settled = true;
      cleanup();
    }
  };

  document.addEventListener("visibilitychange", handleVisibilityChange);

  // 兜底：1.5 秒后页面仍然可见，说明 App 未安装或唤起失败
  timer = window.setTimeout(() => {
    if (settled) return;
    cleanup();
    if (document.hidden === false) {
      openWebSearch(webUrl);
    }
  }, WAKE_UP_FALLBACK_DELAY);

  window.location.href = scheme;
}

/**
 * 小红书搜索 Hook：
 * - Web 端直接打开网页版搜索
 * - Capacitor 原生环境先尝试 Deep Link 唤起 App，失败后自动降级到网页版
 */
export function useXhsSearch() {
  const search = useCallback((input: XhsSearchInput): XhsSearchResult => {
    const keyword = buildXhsKeyword(input);
    const webUrl = `${XHS_WEB_SEARCH_URL}${encodeURIComponent(keyword)}`;

    if (!Capacitor.isNativePlatform()) {
      openWebSearch(webUrl);
      return { keyword, webUrl, mode: "web" };
    }

    const scheme = `${XHS_APP_SCHEME}${encodeURIComponent(keyword)}`;
    openNativeApp(scheme, webUrl);
    return { keyword, webUrl, mode: "native" };
  }, []);

  return { search };
}
