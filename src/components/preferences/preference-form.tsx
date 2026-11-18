"use client";

import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  PREFERENCE_OPTIONS,
  PREFERENCE_STORAGE_KEY,
  isPreferenceId,
} from "@/lib/preferences";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function PreferenceForm() {
  const [selected, setSelected] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PREFERENCE_STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        setSelected(parsed.filter(isPreferenceId));
      }
    } catch {
      // 本地数据损坏时按空选择处理
    }
    setHydrated(true);
  }, []);

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function save() {
    setSaving(true);
    try {
      window.localStorage.setItem(PREFERENCE_STORAGE_KEY, JSON.stringify(selected));
      toast.success("旅行偏好已保存到本设备");
    } catch {
      toast.error("保存失败，请检查浏览器存储权限");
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
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => toggle(option.id)}
              aria-pressed={active}
              className={cn(
                "relative flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all",
                active
                  ? "border-primary bg-primary/5 shadow-sm"
                  : "bg-card hover:border-primary/40 hover:shadow-sm",
              )}
            >
              {active ? (
                <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="h-3 w-3" />
                </span>
              ) : null}
              <span
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-lg",
                  active ? "bg-primary/10 text-primary" : "bg-secondary text-muted-foreground",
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

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="text-xs text-muted-foreground">
          已选择 {selected.length} 项，偏好仅保存在当前浏览器
        </p>
        <Button type="button" onClick={save} disabled={!hydrated || saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          保存偏好
        </Button>
      </div>
    </div>
  );
}
