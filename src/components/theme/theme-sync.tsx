"use client";

import { useEffect, useLayoutEffect } from "react";
import { useTheme } from "next-themes";

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * 将服务端保存的主题同步到客户端，保证换设备/清缓存后仍使用用户选择的主题。
 */
export function ThemeSync({ theme }: { theme: string }) {
  const { theme: current, setTheme } = useTheme();

  useIsomorphicLayoutEffect(() => {
    if (theme && theme !== current) setTheme(theme);
  }, [theme, current, setTheme]);

  return null;
}
