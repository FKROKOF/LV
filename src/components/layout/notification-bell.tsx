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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  content: string;
  tripId: string | null;
  readAt: string | null;
  createdAt: string;
};

const TYPE_META: Record<
  string,
  { icon: typeof Sparkles; className: string }
> = {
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

export function NotificationDialog({
  renderTrigger,
}: {
  renderTrigger: (unread: number) => React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async (silent = false) => {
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
      if (!silent) toast.error("通知加载失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }, []);

  // 首屏取一次未读数，打开面板时刷新列表
  useEffect(() => {
    void load(true);
  }, [load]);

  async function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) await load();
  }

  async function markRead(item: NotificationItem) {
    if (!item.readAt) {
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? { ...entry, readAt: new Date().toISOString() }
            : entry,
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
    }

    if (item.tripId) {
      setOpen(false);
      router.push(`/trips/${item.tripId}`);
    }
  }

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
    } catch {
      toast.error("操作失败，请稍后重试");
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{renderTrigger(unread)}</DialogTrigger>

      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <DialogHeader className="flex-row items-center justify-between space-y-0 border-b px-5 py-4 pr-12">
          <div className="space-y-1">
            <DialogTitle className="text-base">通知中心</DialogTitle>
            <DialogDescription className="text-xs">
              {unread > 0 ? `${unread} 条未读消息` : "暂无未读消息"}
            </DialogDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-xs"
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
        </DialogHeader>

        <div className="max-h-[65vh] overflow-y-auto">
          {loading && items.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-14 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              正在加载通知…
            </div>
          ) : items.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                <Bell className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-medium">还没有通知</p>
              <p className="mt-1 text-xs text-muted-foreground">
                生成行程或选择方案后，消息会出现在这里
              </p>
            </div>
          ) : (
            <ul>
              {items.map((item) => {
                const meta = TYPE_META[item.type] ?? TYPE_META.system;
                const Icon = meta.icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => markRead(item)}
                      className={cn(
                        "flex w-full gap-3 border-b px-5 py-3.5 text-left transition-colors last:border-b-0 hover:bg-secondary/60",
                        !item.readAt && "bg-primary/[0.03]",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                          meta.className,
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span
                            className={cn(
                              "text-sm leading-snug",
                              item.readAt ? "font-medium" : "font-semibold",
                            )}
                          >
                            {item.title}
                          </span>
                          {!item.readAt ? (
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                          ) : null}
                        </span>
                        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                          {item.content}
                        </span>
                        <span className="mt-1.5 block text-[11px] text-muted-foreground/80">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function NotificationBell() {
  return (
    <NotificationDialog
      renderTrigger={(unread) => (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={unread > 0 ? `通知，${unread} 条未读` : "通知"}
          className="relative"
        >
          <Bell className="h-5 w-5" />
          {unread > 0 ? (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground ring-2 ring-card">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </Button>
      )}
    />
  );
}
