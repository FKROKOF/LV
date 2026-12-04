"use client";

import { ExternalLink, MapPinOff } from "lucide-react";
import {
  NAV_PROVIDERS,
  buildNavUrl,
  canNavigatePrecisely,
  type NavMode,
  type NavTarget,
} from "@/lib/navigation";
import { isNativeApp, openExternalUrl } from "@/lib/open-external";
import { cn } from "@/lib/utils";

/**
 * 「用外部地图导航」三连按钮（高德 / 百度 / 腾讯）。
 * 纯 <a> 实现：不依赖任何地图 Key，未安装对应 App 时自动落到网页版。
 */
export function NavProviderButtons({
  target,
  mode = "drive",
  className,
  compact = false,
}: {
  target: NavTarget;
  mode?: NavMode;
  className?: string;
  compact?: boolean;
}) {
  const precise = canNavigatePrecisely(target);

  return (
    <div className={cn("space-y-2", className)}>
      <div className={cn("grid gap-2", compact ? "grid-cols-3" : "grid-cols-3")}>
        {NAV_PROVIDERS.map((provider) => {
          const url = buildNavUrl(provider.id, target, mode);
          return (
            <a
              key={provider.id}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => {
                // 原生壳内改为交给系统处理，否则 WebView 会把 App 本身导航走
                if (!isNativeApp()) return;
                event.preventDefault();
                openExternalUrl(url);
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-xs font-medium transition-colors active:scale-[0.98]",
                provider.className,
              )}
            >
              <span>{provider.short}</span>
              <ExternalLink className="h-3 w-3 opacity-60" />
            </a>
          );
        })}
      </div>
      {precise ? null : (
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
          <MapPinOff className="mt-0.5 h-3 w-3 shrink-0" />
          还没有精确坐标，将按「{target.name}」名称搜索
          {target.city ? `（${target.city}）` : ""}
        </p>
      )}
    </div>
  );
}
