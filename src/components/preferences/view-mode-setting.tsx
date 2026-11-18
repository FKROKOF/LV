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
              "relative flex items-start gap-3 rounded-xl border p-4 text-left transition-colors disabled:cursor-wait",
              active
                ? "border-primary/60 bg-primary/5"
                : "hover:bg-secondary/50",
            )}
          >
            <span
              className={cn(
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground",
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
  );
}
