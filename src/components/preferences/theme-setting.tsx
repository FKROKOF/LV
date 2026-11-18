"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { SEASONAL_THEMES, type SeasonalTheme } from "@/lib/themes";
import { cn } from "@/lib/utils";

const TRANSITION_MS = 450;

function playTransition() {
  const root = document.documentElement;
  root.classList.add("theme-transition");
  window.setTimeout(() => root.classList.remove("theme-transition"), TRANSITION_MS);
}

export function ThemeSetting({ initialTheme }: { initialTheme: string }) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [current, setCurrent] = useState<SeasonalTheme>(
    (SEASONAL_THEMES.find((item) => item.id === initialTheme)?.id ??
      "spring") as SeasonalTheme,
  );
  const [pending, setPending] = useState<SeasonalTheme | null>(null);

  async function change(next: SeasonalTheme) {
    if (next === current || pending) return;
    const previous = current;
    setCurrent(next);
    setPending(next);
    playTransition();
    setTheme(next);

    try {
      const response = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: next }),
      });
      if (!response.ok) throw new Error("failed");
      toast.success(
        `已切换为${SEASONAL_THEMES.find((item) => item.id === next)?.label}`,
      );
      router.refresh();
    } catch {
      setCurrent(previous);
      playTransition();
      setTheme(previous);
      toast.error("主题保存失败，请稍后重试");
    } finally {
      setPending(null);
    }
  }

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        {SEASONAL_THEMES.map((option) => {
          const active = option.id === current;
          const isPending = pending === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => change(option.id)}
              disabled={Boolean(pending)}
              aria-pressed={active}
              className={cn(
                "relative flex items-start gap-3 rounded-xl border p-4 text-left transition-colors disabled:cursor-wait",
                active ? "border-primary/60 bg-primary/5" : "hover:bg-secondary/50",
              )}
            >
              <span className="flex shrink-0 flex-col gap-1.5 pt-0.5">
                <span className="text-base leading-none">{option.emoji}</span>
                <span className="flex gap-1">
                  {option.swatch.map((color) => (
                    <span
                      key={color}
                      className="h-4 w-4 rounded-full border border-black/5 shadow-sm"
                      style={{ backgroundColor: `hsl(${color})` }}
                    />
                  ))}
                </span>
              </span>

              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  {option.label}
                  {isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                  ) : null}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  {option.description}
                </span>
              </span>

              {active ? (
                <Check className="absolute right-3 top-3 h-4 w-4 text-primary" />
              ) : null}
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        主题会保存到账号，换设备登录后自动同步；切换时全局颜色平滑过渡。
      </p>
    </div>
  );
}
