"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { ChevronDown, ChevronRight, LogOut, Search, User } from "lucide-react";
import { getAvatarStyle } from "@/lib/avatars";
import { cn } from "@/lib/utils";
import { NotificationBell } from "@/components/layout/notification-bell";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Crumb = { label: string; href?: string };

const HOME: Crumb = { label: "首页", href: "/dashboard" };
const TRIPS: Crumb = { label: "我的行程", href: "/trips" };
const FOOTPRINTS: Crumb = { label: "拾光", href: "/footprints" };

function buildCrumbs(pathname: string): Crumb[] {
  if (pathname === "/dashboard") return [{ label: "首页" }];
  if (pathname === "/trips") return [HOME, { label: "我的行程" }];
  if (pathname === "/trips/create") {
    return [HOME, TRIPS, { label: "创建行程" }];
  }
  if (pathname === "/trips/import") {
    return [HOME, TRIPS, { label: "导入相册" }];
  }
  if (/^\/trips\/[^/]+\/variants\/?$/.test(pathname)) {
    return [HOME, TRIPS, { label: "方案对比" }];
  }
  if (/^\/trips\/[^/]+\/?$/.test(pathname)) {
    return [HOME, TRIPS, { label: "行程详情" }];
  }
  if (pathname === "/footprints/timeline") {
    return [HOME, FOOTPRINTS, { label: "时间轴" }];
  }
  if (/^\/footprints\/[^/]+\/?$/.test(pathname)) {
    return [HOME, FOOTPRINTS, { label: "打卡详情" }];
  }
  if (pathname === "/footprints") return [HOME, { label: "拾光" }];
  if (pathname === "/notifications") return [HOME, { label: "通知中心" }];
  if (pathname === "/profile") return [HOME, { label: "我的" }];
  if (pathname === "/preferences") {
    return [HOME, { label: "我的", href: "/profile" }, { label: "个性化装扮" }];
  }
  return [HOME];
}

export function AppTopbar({
  displayName,
  avatarStyle,
}: {
  displayName: string;
  avatarStyle: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [keyword, setKeyword] = useState("");

  const crumbs = buildCrumbs(pathname);
  const avatar = getAvatarStyle(avatarStyle);

  // 票根页使用页面内独立顶栏（返回 / 标题 / 新建），首页有自己的品牌顶栏
  if (
    pathname === "/dashboard" ||
    pathname === "/tickets" ||
    pathname.startsWith("/tickets/")
  ) {
    return null;
  }

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = keyword.trim();
    router.push(value ? `/dashboard?q=${encodeURIComponent(value)}` : "/dashboard");
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/50 bg-card/60 pt-[env(safe-area-inset-top)] backdrop-blur-2xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/dashboard" className="md:hidden" aria-label="Bovue 首页">
          <Image
            src="/brand/bovue-mark.png"
            alt="Bovue"
            width={32}
            height={32}
            priority
            className="h-8 w-8 object-contain"
          />
        </Link>

        {/* 面包屑 */}
        <nav aria-label="面包屑" className="flex min-w-0 items-center gap-1.5 text-sm">
          {crumbs.map((crumb, index) => {
            const last = index === crumbs.length - 1;
            return (
              <span key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1.5">
                {index > 0 ? (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                ) : null}
                {crumb.href && !last ? (
                  <Link
                    href={crumb.href}
                    className="truncate text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span
                    className={cn(
                      "truncate",
                      last ? "font-medium text-foreground" : "text-muted-foreground/75",
                    )}
                  >
                    {crumb.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {/* 全局搜索 */}
          <form onSubmit={handleSearch} className="relative hidden md:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索行程、目的地…"
              aria-label="搜索行程"
              className="h-9 w-56 rounded-full border-border/70 bg-card/80 pl-9 text-sm shadow-none lg:w-64"
            />
          </form>

          <NotificationBell />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="h-9 gap-1.5 rounded-full px-1.5 sm:px-2"
                aria-label="账号菜单"
              >
                <Avatar className="h-8 w-8 border">
                  <AvatarFallback className={cn(avatar.gradient, "text-sm text-white")}>
                    {avatar.emoji}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden text-sm font-medium sm:inline">{displayName}</span>
                <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:inline" />
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel className="font-normal">
                <p className="truncate text-sm font-medium text-foreground">{displayName}</p>
                <p className="mt-1 text-xs text-muted-foreground">普通用户</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/trips">
                  <User className="h-4 w-4" />
                  我的行程
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/profile">我的</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/preferences">个性化装扮</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                onSelect={() => signOut({ callbackUrl: "/login" })}
              >
                <LogOut className="h-4 w-4" />
                退出登录
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
