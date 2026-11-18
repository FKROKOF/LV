"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Bell,
  LayoutGrid,
  LogOut,
  MapPinned,
  Route,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AvatarPicker } from "@/components/layout/avatar-picker";

const NAV_ITEMS = [
  { href: "/dashboard", label: "首页", icon: LayoutGrid, match: "exact" },
  { href: "/trips", label: "我的行程", icon: Route, match: "prefix" },
  { href: "/footprints", label: "旅行足迹", icon: MapPinned, match: "prefix" },
  { href: "/preferences", label: "个性化设置", icon: SlidersHorizontal, match: "prefix" },
  { href: "/notifications", label: "通知中心", icon: Bell, match: "prefix" },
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

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-[#0B1220] md:flex">
      {/* Logo */}
      <div className="flex h-16 shrink-0 items-center gap-2.5 px-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white p-1 shadow-sm">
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
          <p className="text-sm font-semibold tracking-tight text-white">Bovue</p>
          <p className="text-[11px] text-slate-500">AI 旅行规划</p>
        </div>
      </div>

      {/* 用户信息 */}
      <div className="mx-3 mt-2 flex items-center gap-3 rounded-xl bg-white/[0.06] p-3">
        <AvatarPicker avatarStyle={avatarStyle} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white">{displayName}</p>
          <span className="mt-1 inline-flex rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-medium text-blue-300">
            普通用户
          </span>
        </div>
      </div>

      {/* 导航 */}
      <nav className="mt-6 flex-1 space-y-1 px-3">
        <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
          导航
        </p>
        {NAV_ITEMS.map((item) => {
          const active = isActive(pathname, item.href, item.match);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-white/10 font-medium text-white"
                  : "text-slate-400 hover:bg-white/5 hover:text-slate-100",
              )}
            >
              <span
                className={cn(
                  "absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-full bg-blue-400 transition-opacity",
                  active ? "opacity-100" : "opacity-0",
                )}
              />
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* 退出登录 */}
      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-400 transition-colors hover:bg-white/5 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
          退出登录
        </button>
      </div>
    </aside>
  );
}
