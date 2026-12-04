"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LayoutGrid, Loader2, MapPinned } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const OPTIONS = [
  {
    value: "footprint",
    label: "足迹视图",
    description: "以地图与打卡为主，适合回顾旅途",
    icon: MapPinned,
  },
  {
    value: "pages",
    label: "多页视图",
    description: "卡片式相册列表，支持左滑操作",
    icon: LayoutGrid,
  },
] as const;

export function ViewModeSetting({ initialMode }: { initialMode: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"footprint" | "pages">(
    initialMode === "pages" ? "pages" : "footprint",
  );
  const [pending, setPending] = useState<string | null>(null);

  async function change(next: "footprint" | "pages") {
    if (next === mode || pending) return;
    const previous = mode;
    setMode(next);
    setPending(next);

    try {
      const response = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ viewMode: next }),
      });
      if (!response.ok) throw new Error("failed");
      toast.success(
        next === "pages" ? "已切换为多页视图" : "已切换为足迹视图",
      );
      router.refresh();
    } catch {
      setMode(previous);
      toast.error("切换失败，请稍后重试");
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {OPTIONS.map((option) => {
        const active = option.value === mode;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => change(option.value)}
            disabled={Boolean(pending)}
            className={cn(
              "group relative flex items-start gap-3 rounded-2xl border p-4 text-left transition-all duration-300 disabled:cursor-wait",
              active
                ? option.value === "footprint"
                  ? "border-[hsl(var(--sky)/0.5)] bg-[hsl(var(--sky)/0.08)] ring-1 ring-[hsl(var(--sky)/0.18)]"
                  : "border-[hsl(var(--lavender)/0.55)] bg-[hsl(var(--lavender)/0.12)] ring-1 ring-[hsl(var(--lavender)/0.2)]"
                : "border-border/70 bg-card hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-card",
            )}
          >
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors duration-250",
                active
                  ? option.value === "footprint"
                    ? "bg-[hsl(var(--sky)/0.14)] text-[hsl(var(--sky))]"
                    : "bg-[hsl(var(--lavender)/0.2)] text-[hsl(262_52%_55%)]"
                  : "bg-secondary text-muted-foreground group-hover:bg-accent group-hover:text-accent-foreground",
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-sm font-medium">
                {option.label}
                {pending === option.value ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                ) : null}
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                {option.description}
              </span>
            </span>
            {active ? (
              <span
                className={cn(
                  "absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full text-white",
                  option.value === "footprint"
                    ? "bg-[hsl(var(--sky))]"
                    : "bg-[hsl(var(--lavender))]",
                )}
              >
                <Check className="h-3 w-3" />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
