"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { ChevronDown, ChevronLeft, LogOut, Search, User } from "lucide-react";
import { getAvatarStyle } from "@/lib/avatars";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AvatarFace } from "@/components/ui/avatar-face";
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

type PageInfo = {
  title: string;
  backHref?: string;
  isModuleRoot?: boolean; // 模块首个页面，不显示返回按钮
};

function resolvePage(pathname: string): PageInfo {
  if (pathname === "/dashboard") return { title: "首页", isModuleRoot: true };
  if (pathname === "/trips") return { title: "我的行程", isModuleRoot: true };
  if (pathname === "/trips/create") return { title: "创建行程", backHref: "/trips" };
  if (pathname === "/trips/import") return { title: "导入相册", backHref: "/trips" };
  if (/^\/trips\/[^/]+\/variants\/?$/.test(pathname)) return { title: "方案对比", backHref: "/trips" };
  if (/^\/trips\/[^/]+\/?$/.test(pathname)) return { title: "行程详情", backHref: "/trips" };
  if (pathname === "/footprints") return { title: "拾光", isModuleRoot: true };
  if (pathname === "/footprints/timeline") return { title: "时间轴", backHref: "/footprints" };
  if (/^\/footprints\/[^/]+\/?$/.test(pathname)) return { title: "打卡详情", backHref: "/footprints" };
  if (pathname === "/companions") return { title: "同行旅伴", isModuleRoot: true };
  if (pathname === "/profile") return { title: "我的", isModuleRoot: true };
  if (pathname === "/preferences") return { title: "个性化装扮", backHref: "/profile" };
  return { title: "Bovue" };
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

  const page = resolvePage(pathname);
  /**
   * 头像以会话里的值为准：换头像时头像选择器会先 update(session)，
   * useSession 立刻拿到新地址，顶栏不用等整页刷新就能同步。
   */
  const { data: session } = useSession();
  const liveAvatarStyle = session?.user?.avatarStyle || avatarStyle;
  const avatar = getAvatarStyle(liveAvatarStyle);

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

  function handleBack() {
    // 有 history 就回退，否则跳回预设的 backHref
    if (window.history.length > 1) {
      router.back();
    } else if (page.backHref) {
      router.push(page.backHref);
    } else {
      router.push("/dashboard");
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/50 bg-card/60 pt-[env(safe-area-inset-top)] backdrop-blur-2xl">
      <div className="flex h-16 items-center gap-2 px-4 sm:px-6 lg:px-8">
        {/* App 风格：返回按钮 + 当前页标题 */}
        {!page.isModuleRoot ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleBack}
            aria-label="返回上一页"
            className="h-10 w-10 shrink-0 rounded-full"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
        ) : null}

        <h1 className={cn(
          "truncate text-base font-semibold text-foreground",
          page.isModuleRoot ? "pl-1" : "",
        )}>
          {page.title}
        </h1>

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

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="h-11 gap-1.5 rounded-full px-1.5 sm:h-9 sm:px-2"
                aria-label="账号菜单"
              >
                <Avatar className="h-8 w-8 border">
                  <AvatarFallback className={cn(avatar.gradient, "text-sm text-white")}>
                    <AvatarFace avatar={avatar} />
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
