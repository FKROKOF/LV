"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  CircleCheck,
  Loader2,
  Megaphone,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  content: string;
  tripId: string | null;
  readAt: string | null;
  createdAt: string;
};

const TYPE_META: Record<string, { icon: typeof Sparkles; className: string }> = {
  trip_generated: {
    icon: Sparkles,
    className: "bg-[hsl(var(--sky)/0.12)] text-[hsl(var(--sky))]",
  },
  variant_selected: {
    icon: CircleCheck,
    className: "bg-[hsl(var(--mint)/0.13)] text-[hsl(var(--mint))]",
  },
  system: {
    icon: Megaphone,
    className: "bg-[hsl(var(--sun)/0.18)] text-[hsl(35_78%_36%)]",
  },
};

export function NotificationList() {
  const router = useRouter();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) throw new Error("load failed");
      const data = (await response.json()) as {
        items: NotificationItem[];
        unread: number;
      };
      setItems(data.items);
      setUnread(data.unread);
    } catch {
      toast.error("通知加载失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function markAllRead() {
    if (unread === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      if (!response.ok) throw new Error("mark all failed");
      const now = new Date().toISOString();
      setItems((prev) => prev.map((item) => ({ ...item, readAt: item.readAt ?? now })));
      setUnread(0);
      toast.success("已全部标记为已读");
      router.refresh();
    } catch {
      toast.error("操作失败，请稍后重试");
    } finally {
      setMarkingAll(false);
    }
  }

  async function openItem(item: NotificationItem) {
    if (!item.readAt) {
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry,
        ),
      );
      setUnread((count) => Math.max(0, count - 1));
      try {
        await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
        });
      } catch {
        toast.error("标记已读失败");
      }
      router.refresh();
    }
    if (item.tripId) router.push(`/trips/${item.tripId}`);
  }

  return (
    <Card className="overflow-hidden border-white/60 bg-card/75 backdrop-blur-md">
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
        <div>
          <p className="text-sm font-medium">
            {unread > 0 ? `${unread} 条未读消息` : "全部消息已读"}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            共 {items.length} 条，保留最近 20 条
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="bg-card/80"
          onClick={markAllRead}
          disabled={unread === 0 || markingAll}
        >
          {markingAll ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CheckCheck className="h-3.5 w-3.5" />
          )}
          全部已读
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-20 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          正在加载通知…
        </div>
      ) : items.length === 0 ? (
        <CardContent className="py-16 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Bell className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium">还没有通知</p>
          <p className="mt-1 text-xs text-muted-foreground">
            生成行程或选择方案后，消息会出现在这里
          </p>
        </CardContent>
      ) : (
        <ul>
          {items.map((item) => {
            const meta = TYPE_META[item.type] ?? TYPE_META.system;
            const Icon = meta.icon;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => openItem(item)}
                  className={cn(
                    "group relative flex w-full gap-3 border-b border-border/40 px-5 py-4 text-left transition-colors duration-250 last:border-b-0 hover:bg-sky/[0.06]",
                    !item.readAt && "bg-sky/[0.04]",
                  )}
                >
                  {!item.readAt ? (
                    <span className="absolute left-0 top-4 bottom-4 w-[3px] rounded-r-full bg-sky/70" />
                  ) : null}
                  <span
                    className={cn(
                      "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                      meta.className,
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-3">
                      <span
                        className={cn(
                          "text-sm leading-snug",
                          item.readAt
                            ? "font-normal text-muted-foreground"
                            : "font-medium text-foreground",
                        )}
                      >
                        {item.title}
                      </span>
                      <span className="mt-0.5 shrink-0 text-[11px] tabular-nums text-muted-foreground/65">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "mt-1 block text-xs leading-relaxed",
                        item.readAt ? "text-muted-foreground/70" : "text-muted-foreground",
                      )}
                    >
                      {item.content}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
