"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

/** 轮询间隔：后台函数通常 20-40 秒完成，3 秒刷新一次足够 */
const REFRESH_INTERVAL_MS = 3000;

/**
 * 生成中等待态。页面本身是 Server Component，这里只负责
 * 定时 router.refresh() 触发服务端重新取 status，一旦变成
 * pending_selection 就会自动渲染出方案列表。
 */
export function GenerationWaiting({
  startedAt,
  days,
}: {
  startedAt: number;
  days: number;
}) {
  const router = useRouter();
  const [elapsed, setElapsed] = useState(() =>
    Math.max(0, Math.floor((Date.now() - startedAt) / 1000)),
  );

  useEffect(() => {
    const tick = setInterval(() => {
      setElapsed(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);
    const refresh = setInterval(() => router.refresh(), REFRESH_INTERVAL_MS);
    return () => {
      clearInterval(tick);
      clearInterval(refresh);
    };
  }, [router, startedAt]);

  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-5 px-6 py-16 text-center">
        <div className="relative">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[hsl(var(--sky)/0.12)]">
            <Sparkles className="h-7 w-7 text-[hsl(var(--sky))]" />
          </div>
          <Loader2 className="absolute -bottom-1 -right-1 h-6 w-6 animate-spin text-[hsl(var(--sky))]" />
        </div>

        <div className="space-y-2">
          <p className="text-base font-medium">正在生成 {days} 天的 3 套方案</p>
          <p className="text-sm text-muted-foreground">
            AI 正在安排每天的景点、餐饮与住宿，通常需要 20-60 秒。
            <br />
            这个页面会自动刷新，可以先去别的页面，稍后回来查看。
          </p>
        </div>

        <p className="text-xs tabular-nums text-muted-foreground">
          已等待 {elapsed} 秒
        </p>
      </CardContent>
    </Card>
  );
}
