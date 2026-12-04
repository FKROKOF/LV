"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ClipboardList,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type ChecklistItemData = {
  id: string;
  tripId: string;
  text: string;
  category: string;
  isCompleted: boolean;
  createdAt: string;
};

const CHECKLIST_CATEGORIES = [
  { value: "证件", emoji: "📄" },
  { value: "电子设备", emoji: "🔌" },
  { value: "衣物", emoji: "🧥" },
  { value: "其他", emoji: "🎒" },
] as const;

const DEFAULT_CATEGORY = "其他";

export function TripChecklist({ tripId }: { tripId: string }) {
  const [items, setItems] = useState<ChecklistItemData[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [category, setCategory] = useState<string>(DEFAULT_CATEGORY);
  const [adding, setAdding] = useState(false);
  const addingRef = useRef(false);
  const [aiLoading, setAiLoading] = useState(false);
  const aiLoadingRef = useRef(false);
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({
    证件: true,
    电子设备: true,
    衣物: true,
    其他: true,
  });

  // 右滑 / 长按删除相关状态
  const [swipe, setSwipe] = useState<{ id: string; dx: number } | null>(null);
  const touchRef = useRef<{
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const longPressRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(`/api/trips/${tripId}/checklist`);
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error ?? "清单加载失败");
        }
        if (!cancelled) {
          setItems(data.items as ChecklistItemData[]);
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(error instanceof Error ? error.message : "清单加载失败");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  const completedCount = useMemo(
    () => items.filter((item) => item.isCompleted).length,
    [items],
  );
  const total = items.length;
  const percent = total === 0 ? 0 : Math.round((completedCount / total) * 100);

  const groups = useMemo(
    () =>
      CHECKLIST_CATEGORIES.map((entry) => ({
        ...entry,
        items: items.filter((item) => item.category === entry.value),
      })).filter((group) => group.items.length > 0),
    [items],
  );

  async function toggleItem(item: ChecklistItemData) {
    const next = !item.isCompleted;
    setItems((prev) =>
      prev.map((entry) =>
        entry.id === item.id ? { ...entry, isCompleted: next } : entry,
      ),
    );

    try {
      const response = await fetch(
        `/api/trips/${tripId}/checklist/${item.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isCompleted: next }),
        },
      );
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error ?? "更新失败");
      }
    } catch (error) {
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, isCompleted: !next } : entry,
        ),
      );
      toast.error(error instanceof Error ? error.message : "更新失败");
    }
  }

  async function removeItem(id: string) {
    const snapshot = items;
    setItems((prev) => prev.filter((item) => item.id !== id));

    try {
      const response = await fetch(`/api/trips/${tripId}/checklist/${id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error ?? "删除失败");
      }
      toast.success("已删除");
    } catch (error) {
      setItems(snapshot);
      toast.error(error instanceof Error ? error.message : "删除失败");
    }
  }

  async function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = text.trim();
    if (!value || addingRef.current) return;

    addingRef.current = true;
    setAdding(true);
    try {
      const response = await fetch(`/api/trips/${tripId}/checklist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: value, category }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "添加失败");
      }
      setItems((prev) => [...prev, data.item as ChecklistItemData]);
      setText("");
      setOpenCategories((prev) => ({ ...prev, [category]: true }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "添加失败");
    } finally {
      addingRef.current = false;
      setAdding(false);
    }
  }

  async function handleAiGenerate() {
    if (aiLoadingRef.current) return;

    aiLoadingRef.current = true;
    setAiLoading(true);
    try {
      const response = await fetch(
        `/api/trips/${tripId}/checklist/generate`,
        { method: "POST" },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? "生成清单失败");
      }

      const newItems = (data.items ?? []) as ChecklistItemData[];
      if (newItems.length > 0) {
        setItems((prev) => {
          const existingIds = new Set(prev.map((item) => item.id));
          return [
            ...prev,
            ...newItems.filter((item) => !existingIds.has(item.id)),
          ];
        });
        setOpenCategories({
          证件: true,
          电子设备: true,
          衣物: true,
          其他: true,
        });
      }

      if (data.notice) {
        toast.info(data.notice);
      } else if (newItems.length > 0) {
        toast.success(`已生成 ${newItems.length} 项准备清单`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "生成清单失败");
    } finally {
      aiLoadingRef.current = false;
      setAiLoading(false);
    }
  }

  function clearLongPress() {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  }

  function handleTouchStart(
    event: React.TouchEvent<HTMLDivElement>,
    item: ChecklistItemData,
  ) {
    const touch = event.touches[0];
    touchRef.current = { id: item.id, x: touch.clientX, y: touch.clientY };
    longPressFiredRef.current = false;
    clearLongPress();
    longPressRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      void removeItem(item.id);
    }, 650);
  }

  function handleTouchMove(
    event: React.TouchEvent<HTMLDivElement>,
    item: ChecklistItemData,
  ) {
    const start = touchRef.current;
    if (!start || start.id !== item.id) return;

    const touch = event.touches[0];
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);

    if (Math.abs(dx) > 6 || dy > 6) {
      clearLongPress();
    }
    if (dy > 24) {
      setSwipe(null);
      return;
    }
    if (dx > 0) {
      setSwipe({ id: item.id, dx: Math.min(dx, 96) });
    }
  }

  function handleTouchEnd(item: ChecklistItemData) {
    clearLongPress();
    const start = touchRef.current;
    const currentDx = swipe && swipe.id === item.id ? swipe.dx : 0;
    touchRef.current = null;
    setSwipe(null);

    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    if (start && start.id === item.id && currentDx >= 64) {
      void removeItem(item.id);
    }
  }

  return (
    <div className="space-y-4">
      <Button
        type="button"
        onClick={handleAiGenerate}
        disabled={aiLoading}
        className="h-11 w-full rounded-2xl bg-gradient-to-r from-primary to-[hsl(var(--coral))] text-primary-foreground shadow-[0_14px_30px_-18px_hsl(var(--primary)/0.75)] transition-transform active:scale-[0.99]"
      >
        {aiLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
        {aiLoading ? "AI 正在列清单…" : "AI 帮我列清单"}
      </Button>

      <Card className="overflow-hidden rounded-3xl border-border/70">
        <CardContent className="p-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-sm font-medium">行前准备进度</p>
              <p className="mt-1 text-xs text-muted-foreground">
                已完成 {completedCount} / 总任务 {total}
              </p>
            </div>
            <span className="text-2xl font-semibold tabular-nums text-emerald-600">
              {percent}%
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-500 transition-all duration-500 ease-out"
              style={{ width: `${percent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-16 w-full rounded-2xl" />
        </div>
      ) : total === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-border/80 bg-muted/20 px-6 py-10 text-center">
          <ClipboardList className="h-8 w-8 text-muted-foreground/60" />
          <p className="text-sm font-medium">清单还是空的</p>
          <p className="text-xs text-muted-foreground">
            在下方输入第一项，或点上方按钮让 AI 帮你列
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((group) => {
            const open = openCategories[group.value] ?? true;
            const done = group.items.filter((item) => item.isCompleted).length;

            return (
              <div
                key={group.value}
                className="overflow-hidden rounded-3xl border border-border/70 bg-card"
              >
                <button
                  type="button"
                  onClick={() =>
                    setOpenCategories((prev) => ({
                      ...prev,
                      [group.value]: !open,
                    }))
                  }
                  className="flex w-full items-center gap-2 px-4 py-3 text-left transition-colors hover:bg-accent/40"
                >
                  <span className="text-base">{group.emoji}</span>
                  <span className="text-sm font-medium">{group.value}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                    {done}/{group.items.length}
                  </span>
                  <ChevronDown
                    className={cn(
                      "ml-auto h-4 w-4 text-muted-foreground transition-transform duration-200",
                      open && "rotate-180",
                    )}
                  />
                </button>

                {open ? (
                  <div className="animate-in fade-in-0 slide-in-from-top-1 space-y-1 px-2 pb-2 duration-200">
                    {group.items.map((item) => {
                      const offset =
                        swipe && swipe.id === item.id ? swipe.dx : 0;

                      return (
                        <div
                          key={item.id}
                          className="group relative overflow-hidden rounded-2xl"
                        >
                          <div className="absolute inset-y-0 right-0 flex w-24 items-center justify-end bg-destructive/10 pr-4 text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </div>

                          <div
                            className="relative flex touch-pan-y items-center gap-3 bg-card px-3 py-2.5 transition-transform duration-200 ease-out"
                            style={{ transform: `translateX(${offset}px)` }}
                            onTouchStart={(event) => handleTouchStart(event, item)}
                            onTouchMove={(event) => handleTouchMove(event, item)}
                            onTouchEnd={() => handleTouchEnd(item)}
                            onTouchCancel={() => handleTouchEnd(item)}
                          >
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={item.isCompleted}
                              aria-label={item.text}
                              onClick={() => toggleItem(item)}
                              className={cn(
                                "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition-all duration-200",
                                item.isCompleted
                                  ? "border-emerald-500 bg-emerald-500 text-white"
                                  : "border-border bg-background hover:border-emerald-400",
                              )}
                            >
                              <Check
                                className={cn(
                                  "h-3.5 w-3.5 transition-all duration-200",
                                  item.isCompleted
                                    ? "scale-100 opacity-100"
                                    : "scale-50 opacity-0",
                                )}
                              />
                            </button>

                            <span
                              className={cn(
                                "min-w-0 flex-1 text-sm leading-relaxed transition-all duration-200",
                                item.isCompleted
                                  ? "text-slate-400 line-through"
                                  : "text-foreground",
                              )}
                            >
                              {item.text}
                            </span>

                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              aria-label={`删除 ${item.text}`}
                              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground/60 transition-colors hover:bg-destructive/10 hover:text-destructive sm:flex sm:opacity-0 sm:group-hover:opacity-100"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="sticky bottom-3 z-10 rounded-2xl border border-border/80 bg-card/95 p-2 shadow-[0_18px_40px_-28px_hsl(222_26%_17%/0.45)] backdrop-blur"
      >
        <div className="flex items-center gap-2">
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label="选择分类"
            className="h-10 shrink-0 rounded-xl border border-border/80 bg-background px-2 text-xs outline-none transition-colors focus:border-primary/50"
          >
            {CHECKLIST_CATEGORIES.map((entry) => (
              <option key={entry.value} value={entry.value}>
                {entry.emoji} {entry.value}
              </option>
            ))}
          </select>
          <Input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="添加待办，如：身份证、充电宝"
            maxLength={60}
            className="h-10 flex-1 rounded-xl border-border/80"
          />
          <Button
            type="submit"
            size="icon"
            disabled={!text.trim() || adding}
            className="h-10 w-10 shrink-0 rounded-xl"
            aria-label="添加待办"
          >
            {adding ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
