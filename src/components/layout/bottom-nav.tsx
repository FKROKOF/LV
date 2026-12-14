"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleUser, Compass, LayoutGrid, Route, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUnreadCount } from "@/components/layout/use-unread-count";

const ITEMS = [
  {
    href: "/dashboard",
    label: "首页",
    icon: LayoutGrid,
    active: (pathname: string) => pathname === "/dashboard",
  },
  {
    href: "/trips",
    label: "我的行程",
    icon: Route,
    active: (pathname: string) =>
      pathname === "/trips" ||
      (pathname.startsWith("/trips/") && !pathname.startsWith("/trips/create")),
  },
  {
    href: "/companions",
    label: "同行旅伴",
    icon: Users,
    active: (pathname: string) => pathname.startsWith("/companions"),
  },
  {
    // 拾光 = 足迹地图 + 城市票根，票根已并入该模块
    href: "/footprints",
    label: "拾光",
    icon: Compass,
    active: (pathname: string) =>
      pathname.startsWith("/footprints") || pathname.startsWith("/tickets"),
  },
  {
    href: "/profile",
    label: "我的",
    icon: CircleUser,
    active: (pathname: string) =>
      pathname.startsWith("/profile") || pathname.startsWith("/preferences"),
  },
] as const;

export function BottomNav() {
  const pathname = usePathname();
  const unreadCount = useUnreadCount();

  return (
    <nav className="fixed inset-x-4 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 md:hidden">
      <div className="mx-auto flex h-[4.25rem] max-w-md items-stretch gap-1 rounded-full border border-border/60 bg-card/85 px-2 shadow-[0_18px_45px_-24px_hsl(222_26%_17%/0.45)] ring-1 ring-white/60 backdrop-blur-xl">
        {ITEMS.map((item) => {
          const active = item.active(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] transition-all duration-250",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "relative flex h-8 w-full max-w-[3.5rem] items-center justify-center rounded-full transition-all duration-250",
                  active ? "bg-primary/10" : "bg-transparent",
                )}
              >
                <Icon className="h-[19px] w-[19px]" />
                {item.href === "/companions" && unreadCount > 0 ? (
                  <span
                    className="absolute right-2 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[hsl(var(--coral))] px-1 text-[9px] font-semibold leading-none text-white ring-2 ring-card"
                    aria-label={`${unreadCount} 条未读消息`}
                  >
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
              </span>
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
