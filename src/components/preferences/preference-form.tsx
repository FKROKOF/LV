"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  PREFERENCE_OPTIONS,
  PREFERENCE_STORAGE_KEY,
  isPreferenceId,
} from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type Tone = {
  active: string;
  icon: string;
  check: string;
};

/** 每个偏好对应的辅助色，选中时边框 / 图标 / 勾选同步变色 */
const TONES: Record<string, Tone> = {
  nature: {
    active:
      "border-[hsl(var(--mint)/0.5)] bg-[hsl(var(--mint)/0.10)] shadow-[0_10px_24px_-20px_hsl(var(--mint)/0.8)] ring-1 ring-[hsl(var(--mint)/0.18)]",
    icon: "bg-[hsl(var(--mint)/0.16)] text-[hsl(var(--mint))]",
    check: "bg-[hsl(var(--mint))] text-white",
  },
  culture: {
    active:
      "border-[hsl(var(--lavender)/0.55)] bg-[hsl(var(--lavender)/0.14)] shadow-[0_10px_24px_-20px_hsl(var(--lavender)/0.9)] ring-1 ring-[hsl(var(--lavender)/0.22)]",
    icon: "bg-[hsl(var(--lavender)/0.2)] text-[hsl(262_52%_55%)]",
    check: "bg-[hsl(var(--lavender))] text-white",
  },
  food: {
    active:
      "border-[hsl(var(--coral)/0.5)] bg-[hsl(var(--coral)/0.09)] shadow-[0_10px_24px_-20px_hsl(var(--coral)/0.85)] ring-1 ring-[hsl(var(--coral)/0.18)]",
    icon: "bg-[hsl(var(--coral)/0.14)] text-[hsl(var(--coral))]",
    check: "bg-[hsl(var(--coral))] text-white",
  },
  family: {
    active:
      "border-[hsl(var(--lemon)/0.65)] bg-[hsl(var(--lemon)/0.16)] shadow-[0_10px_24px_-20px_hsl(var(--lemon)/0.9)] ring-1 ring-[hsl(var(--lemon)/0.24)]",
    icon: "bg-[hsl(var(--lemon)/0.26)] text-[hsl(38_72%_36%)]",
    check: "bg-[hsl(41_88%_52%)] text-white",
  },
  photo: {
    active:
      "border-[hsl(var(--sky)/0.5)] bg-[hsl(var(--sky)/0.09)] shadow-[0_10px_24px_-20px_hsl(var(--sky)/0.8)] ring-1 ring-[hsl(var(--sky)/0.18)]",
    icon: "bg-[hsl(var(--sky)/0.14)] text-[hsl(var(--sky))]",
    check: "bg-[hsl(var(--sky))] text-white",
  },
  relax: {
    active:
      "border-[hsl(var(--peach)/0.7)] bg-[hsl(var(--peach)/0.16)] shadow-[0_10px_24px_-20px_hsl(var(--peach)/0.95)] ring-1 ring-[hsl(var(--peach)/0.26)]",
    icon: "bg-[hsl(var(--peach)/0.3)] text-[hsl(18_68%_45%)]",
    check: "bg-[hsl(18_82%_62%)] text-white",
  },
};

export function PreferenceForm({
  initialPreferences,
}: {
  initialPreferences: string[];
}) {
  const [selected, setSelected] = useState<string[]>(initialPreferences);
  const [saving, setSaving] = useState(false);

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function save() {
    setSaving(true);
    try {
      const response = await fetch("/api/user/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: selected }),
      });
      const data = (await response.json().catch(() => null)) as {
        preferences?: unknown;
        error?: string;
      } | null;

      if (!response.ok) {
        toast.error(data?.error ?? "旅行偏好保存失败，请稍后重试");
        return;
      }

      const savedPreferences = Array.isArray(data?.preferences)
        ? Array.from(new Set(data.preferences.filter(isPreferenceId)))
        : selected;
      setSelected(savedPreferences);
      try {
        window.localStorage.setItem(
          PREFERENCE_STORAGE_KEY,
          JSON.stringify(savedPreferences),
        );
      } catch {
        // 账号已保存成功，本地缓存不可用时静默降级
      }
      toast.success("旅行偏好已同步到账号");
    } catch {
      toast.error("保存失败，请检查网络后重试");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {PREFERENCE_OPTIONS.map((option) => {
          const active = selected.includes(option.id);
          const Icon = option.icon;
          const tone = TONES[option.id] ?? TONES.photo;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => toggle(option.id)}
              aria-pressed={active}
              className={cn(
                "group relative flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all duration-300",
                active
                  ? tone.active
                  : "border-border/70 bg-card hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-card",
              )}
            >
              {active ? (
                <span
                  className={cn(
                    "absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full",
                    tone.check,
                  )}
                >
                  <Check className="h-3 w-3" />
                </span>
              ) : null}
              <span
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-250",
                  active
                    ? tone.icon
                    : "bg-secondary text-muted-foreground group-hover:bg-accent group-hover:text-accent-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="text-sm font-medium">{option.label}</span>
              <span className="text-xs text-muted-foreground">{option.hint}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-4">
        <p className="text-xs text-muted-foreground">
          已选择 {selected.length} 项，偏好将同步到账号并缓存到本设备
        </p>
        <Button type="button" onClick={save} disabled={saving} className="btn-coral">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          保存偏好
        </Button>
      </div>
    </div>
  );
}
