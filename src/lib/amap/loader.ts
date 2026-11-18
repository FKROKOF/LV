"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

let loaderPromise: Promise<any> | null = null;

export function getAmapJsKey() {
  return process.env.NEXT_PUBLIC_AMAP_JS_KEY?.trim() ?? "";
}

export function loadAmap(): Promise<any> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("高德地图只能在浏览器中加载"));
  }

  const win = window as unknown as { AMap?: any; _AMapSecurityConfig?: any };
  if (win.AMap) return Promise.resolve(win.AMap);

  const key = getAmapJsKey();
  if (!key) return Promise.reject(new Error("AMAP_JS_KEY_MISSING"));

  if (loaderPromise) return loaderPromise;

  loaderPromise = new Promise((resolve, reject) => {
    const securityCode = process.env.NEXT_PUBLIC_AMAP_SECURITY_CODE?.trim();
    if (securityCode) {
      win._AMapSecurityConfig = { securityJsCode: securityCode };
    }

    const script = document.createElement("script");
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(key)}`;
    script.async = true;
    script.onload = () => {
      if (win.AMap) resolve(win.AMap);
      else reject(new Error("高德 JS API 初始化失败"));
    };
    script.onerror = () => {
      loaderPromise = null;
      script.remove();
      reject(new Error("高德 JS API 加载失败，请检查 Key 与网络"));
    };

    document.head.appendChild(script);
  });

  return loaderPromise;
}
