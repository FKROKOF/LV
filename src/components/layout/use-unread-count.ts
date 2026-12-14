"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/** 本地标已读后广播，让导航栏红点立刻跟着变，不用等下一次轮询 */
export const UNREAD_CHANGED_EVENT = "companions:unread-changed";

export function notifyUnreadChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(UNREAD_CHANGED_EVENT));
  }
}

/**
 * 导航栏「同行旅伴」红点的未读总数（私聊 + 通知）。
 * 轮询够用且便宜：25 秒一次，切页面时立刻再拉一次，本地标已读时立即拉一次。
 */
export function useUnreadCount() {
  const pathname = usePathname();
  const [total, setTotal] = useState(0);

  useEffect(() => {
    let alive = true;

    async function refresh() {
      try {
        const response = await fetch("/api/companions/unread", {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = await response.json().catch(() => null);
        if (alive && typeof data?.total === "number") {
          setTotal(data.total);
        }
      } catch {
        // 网络抖动就跳过这一轮，别打扰用户
      }
    }

    void refresh();
    const timer = setInterval(refresh, 25000);
    const onChanged = () => void refresh();
    window.addEventListener(UNREAD_CHANGED_EVENT, onChanged);

    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener(UNREAD_CHANGED_EVENT, onChanged);
    };
  }, [pathname]);

  return total;
}
