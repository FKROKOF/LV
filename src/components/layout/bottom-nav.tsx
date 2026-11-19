"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, MapPinned, Route, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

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
    href: "/footprints",
    label: "足迹地图",
    icon: MapPinned,
    active: (pathname: string) => pathname.startsWith("/footprints"),
  },
  {
    href: "/preferences",
    label: "设置",
    icon: Settings,
    active: (pathname: string) => pathname.startsWith("/preferences"),
  },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-card/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <div className="mx-auto flex h-16 max-w-md items-stretch justify-around px-3">
        {ITEMS.map((item) => {
          const active = item.active(pathname);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-1 text-[11px] transition-all duration-250",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-12 items-center justify-center rounded-full transition-all duration-250",
                  active ? "bg-primary/10" : "bg-transparent",
                )}
              >
                <Icon className="h-[19px] w-[19px]" />
              </span>
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
