import Link from "next/link";
import { Bell, CircleCheck, Megaphone, Sparkles } from "lucide-react";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  content: string;
  tripId: string | null;
  readAt: Date | null;
  createdAt: Date;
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

export function NotificationPanel({ items }: { items: NotificationItem[] }) {
  const unread = items.filter((item) => !item.readAt).length;

  return (
    <Card className="overflow-hidden rounded-3xl border-0 bg-card/85 shadow-[0_8px_30px_rgb(0,0,0,0.04)] backdrop-blur-xl xl:sticky xl:top-24">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <span className="section-title">最近通知</span>
          {unread > 0 ? (
            <span className="rounded-full bg-sky/[0.12] px-1.5 py-0.5 text-[10px] font-medium leading-none text-[hsl(var(--sky))]">
              {unread}
            </span>
          ) : null}
        </div>
        <Link
          href="/notifications"
          className="text-xs text-muted-foreground transition-colors hover:text-primary"
        >
          查看全部
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Bell className="h-4 w-4" />
          </span>
          <p className="mt-3 text-xs text-muted-foreground">暂无通知</p>
        </div>
      ) : (
        <ul>
          {items.map((item) => {
            const meta = TYPE_META[item.type] ?? TYPE_META.system;
            const Icon = meta.icon;
            const href = item.tripId ? `/trips/${item.tripId}` : "/notifications";
            return (
              <li key={item.id}>
                <Link
                  href={href}
                  className="flex gap-2.5 border-b border-border/40 px-4 py-3 transition-colors duration-250 last:border-b-0 hover:bg-accent/40"
                >
                  <span
                    className={cn(
                      "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl",
                      meta.className,
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-start gap-1.5">
                      <span
                        className={cn(
                          "line-clamp-2 text-xs leading-snug",
                          item.readAt ? "font-normal text-muted-foreground" : "font-medium text-foreground",
                        )}
                      >
                        {item.title}
                      </span>
                      {!item.readAt ? (
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-sky/80" />
                      ) : null}
                    </span>
                    <span className="mt-1 block text-[11px] text-muted-foreground/70">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
