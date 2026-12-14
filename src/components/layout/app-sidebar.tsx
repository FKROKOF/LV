"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { CircleUser, Compass, LayoutGrid, LogOut, Route, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { AvatarPicker } from "@/components/layout/avatar-picker";
import { useUnreadCount } from "@/components/layout/use-unread-count";

const NAV_ITEMS = [
  { href: "/dashboard", label: "首页", icon: LayoutGrid, match: "exact" },
  { href: "/trips", label: "我的行程", icon: Route, match: "prefix" },
  { href: "/companions", label: "同行旅伴", icon: Users, match: "prefix" },
  { href: "/footprints", label: "拾光", icon: Compass, match: "prefix" },
  { href: "/profile", label: "我的", icon: CircleUser, match: "prefix" },
] as const;

function isActive(pathname: string, href: string, match: "exact" | "prefix") {
  return match === "exact" ? pathname === href : pathname.startsWith(href);
}

export function AppSidebar({
  displayName,
  avatarStyle,
}: {
  displayName: string;
  avatarStyle: string;
}) {
  const pathname = usePathname();
  // 与顶栏一致：跟着会话实时变，换头像不需要刷新整页
  const { data: session } = useSession();
  const liveAvatarStyle = session?.user?.avatarStyle || avatarStyle;
  // 有未读私聊 / 通知时，在「同行旅伴」上挂个红点数字
  const unreadCount = useUnreadCount();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/50 bg-card/65 backdrop-blur-2xl md:flex">
      {/* Logo */}
      <div className="flex h-16 shrink-0 items-center gap-2.5 px-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-secondary/80 p-1 ring-1 ring-border/60">
          <Image
            src="/brand/bovue-mark.png"
            alt="Bovue"
            width={32}
            height={32}
            priority
            className="h-7 w-7 object-contain"
          />
        </span>
        <div className="leading-tight">
          <p className="text-sm font-semibold tracking-tight text-foreground">Bovue</p>
          <p className="text-[11px] text-muted-foreground">AI 旅行规划</p>
        </div>
      </div>

      {/* 用户信息 */}
      <div className="mx-3 mt-1 flex items-center gap-3 rounded-2xl border border-border/60 bg-secondary/50 p-3">
        <AvatarPicker avatarStyle={liveAvatarStyle} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{displayName}</p>
          <span className="mt-1 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
            普通用户
          </span>
        </div>
      </div>

      {/* 导航 */}
      <nav className="mt-6 flex-1 space-y-1 px-3">
        <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground/70">
          导航
        </p>
        {NAV_ITEMS.map((item) => {
          const active =
            isActive(pathname, item.href, item.match) ||
            (item.href === "/profile" && pathname.startsWith("/preferences"));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all duration-250",
                active
                  ? "bg-gradient-to-r from-primary/[0.09] via-primary/[0.04] to-transparent font-medium text-primary"
                  : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-gradient-to-b from-[hsl(var(--sky))] via-primary to-[hsl(var(--lavender))] transition-all duration-250",
                  active ? "opacity-100" : "opacity-0",
                )}
              />
              <Icon className={cn("h-[18px] w-[18px] shrink-0", active && "text-primary")} />
              {item.label}
              {item.href === "/companions" && unreadCount > 0 ? (
                <span
                  className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-[hsl(var(--coral))] px-1 text-[10px] font-semibold leading-none text-white"
                  aria-label={`${unreadCount} 条未读消息`}
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      {/* 退出登录 */}
      <div className="border-t border-border/60 p-3">
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-muted-foreground transition-all duration-250 hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="h-4 w-4" />
          退出登录
        </button>
      </div>
    </aside>
  );
}
