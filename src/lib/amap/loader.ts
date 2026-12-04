"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

type AmapConfig = {
  enabled: boolean;
  key: string;
  securityCode: string;
};

let loaderPromise: Promise<any> | null = null;
let configPromise: Promise<AmapConfig> | null = null;

function readBuildTimeConfig(): AmapConfig {
  const key = process.env.NEXT_PUBLIC_AMAP_JS_KEY?.trim() ?? "";
  const securityCode =
    process.env.NEXT_PUBLIC_AMAP_SECURITY_CODE?.trim() ?? "";
  return { enabled: Boolean(key), key, securityCode };
}

/**
 * 地图 Key 由平台统一提供：
 * 优先使用构建期变量，缺失时向服务端实时读取，用户无需自行配置。
 */
export function resolveAmapConfig(): Promise<AmapConfig> {
  const buildTime = readBuildTimeConfig();
  if (buildTime.enabled) return Promise.resolve(buildTime);
  if (configPromise) return configPromise;

  configPromise = fetch("/api/amap/config", { credentials: "same-origin" })
    .then(async (response) => {
      if (!response.ok) throw new Error(`AMAP_CONFIG_${response.status}`);
      const data = (await response.json()) as Partial<AmapConfig>;
      return {
        enabled: Boolean(data.enabled && data.key),
        key: typeof data.key === "string" ? data.key : "",
        securityCode:
          typeof data.securityCode === "string" ? data.securityCode : "",
      };
    })
    .catch(() => {
      configPromise = null;
      return { enabled: false, key: "", securityCode: "" };
    });

  return configPromise;
}

export function loadAmap(): Promise<any> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("高德地图只能在浏览器中加载"));
  }

  const win = window as unknown as { AMap?: any; _AMapSecurityConfig?: any };
  if (win.AMap) return Promise.resolve(win.AMap);
  if (loaderPromise) return loaderPromise;

  loaderPromise = resolveAmapConfig().then((config) => {
    if (!config.enabled) {
      loaderPromise = null;
      throw new Error("AMAP_JS_KEY_MISSING");
    }

    return new Promise((resolve, reject) => {
      if (config.securityCode) {
        win._AMapSecurityConfig = { securityJsCode: config.securityCode };
      }

      const script = document.createElement("script");
      script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(
        config.key,
      )}`;
      script.async = true;
      script.onload = () => {
        if (win.AMap) resolve(win.AMap);
        else {
          loaderPromise = null;
          reject(new Error("高德 JS API 初始化失败"));
        }
      };
      script.onerror = () => {
        loaderPromise = null;
        script.remove();
        reject(new Error("高德 JS API 加载失败，请检查网络"));
      };

      document.head.appendChild(script);
    });
  });

  return loaderPromise;
}
