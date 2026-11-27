import Image from "next/image";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import {
  CalendarDays,
  CircleCheck,
  MapPin,
  Navigation,
  Plus,
  Route,
  Sparkles,
  UserRound,
} from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format";
import {
  TRIP_STATUS_META,
  getTripDisplayStatus,
  type TripStatus,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { TripFilters } from "@/components/trip/trip-filters";
import { EmptyState } from "@/components/trip/empty-state";
import { NotificationPanel } from "@/components/dashboard/notification-panel";
import { TripRowActions } from "@/components/dashboard/trip-row-actions";
import { DashboardBackdrop } from "@/components/dashboard/dashboard-backdrop";
import { Button } from "@/components/ui/button";

const STATUS_VALUES = Object.keys(TRIP_STATUS_META) as TripStatus[];

const CARD_SHADOW = "shadow-[0_8px_30px_rgb(0,0,0,0.04)]";
const CARD_HOVER =
  "hover:-translate-y-0.5 hover:shadow-[0_16px_44px_rgb(0,0,0,0.09)]";

const STAT_TONES = {
  blue: "bg-[hsl(var(--sky)/0.14)] text-[hsl(var(--sky))]",
  emerald: "bg-emerald-50 text-emerald-500",
  orange: "bg-orange-50 text-orange-500",
  pink: "bg-pink-50 text-pink-500",
} as const;

/** 旅行进度为示意值：完成 = 100%，已生成方案 = 60%，生成中 = 20% */
function tripProgress(status: string) {
  if (status === "completed") return 100;
  if (status === "selected") return 60;
  return 20;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: { status?: string; q?: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const statusFilter = STATUS_VALUES.find((value) => value === searchParams?.status);
  const keyword = searchParams?.q?.trim() ?? "";
  const searchWhere = keyword
    ? {
        OR: [
          { title: { contains: keyword } },
          { destination: { contains: keyword } },
        ],
      }
    : {};

  const [trips, grouped, sumDays, notifications] = await Promise.all([
    prisma.trip.findMany({
      where: {
        userId: session.user.id,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...searchWhere,
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        destination: true,
        days: true,
        status: true,
        startDate: true,
        endDate: true,
        createdAt: true,
        _count: { select: { itineraries: true } },
      },
    }),
    prisma.trip.groupBy({
      by: ["status"],
      where: { userId: session.user.id, ...searchWhere },
      _count: { _all: true },
    }),
    prisma.trip.aggregate({
      where: { userId: session.user.id },
      _sum: { days: true },
    }),
    prisma.notification.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        type: true,
        title: true,
        content: true,
        tripId: true,
        readAt: true,
        createdAt: true,
      },
    }),
  ]);

  const counts: Record<"all" | TripStatus, number> = {
    all: 0,
    generating: 0,
    selected: 0,
    completed: 0,
  };
  grouped.forEach((group) => {
    const status = group.status as TripStatus;
    if (status in counts) counts[status] = group._count._all;
    counts.all += group._count._all;
  });

  const stats = [
    {
      label: "总行程数",
      value: counts.all,
      suffix: "个",
      icon: Route,
      tone: STAT_TONES.blue,
    },
    {
      label: "已完成行程",
      value: counts.completed,
      suffix: "个",
      icon: CircleCheck,
      tone: STAT_TONES.emerald,
    },
    {
      label: "待生成 / 生成中",
      value: counts.generating,
      suffix: "个",
      icon: Sparkles,
      tone: STAT_TONES.orange,
    },
    {
      label: "累计规划天数",
      value: sumDays._sum.days ?? 0,
      suffix: "天",
      icon: CalendarDays,
      tone: STAT_TONES.pink,
    },
  ];

  return (
    <div className="relative isolate min-h-screen">
      <DashboardBackdrop />

      <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-[calc(env(safe-area-inset-top)+1.5rem)] sm:px-6 lg:px-8">
        {/* 顶栏：Logo + 快捷入口 */}
        <header className="flex items-center justify-between">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 rounded-full pr-2 transition-transform active:scale-95"
            aria-label="Bovue 首页"
          >
            <Image
              src="/brand/bovue-mark.png"
              alt=""
              width={36}
              height={36}
              priority
              className="h-9 w-9 object-contain"
            />
            <span className="text-[15px] font-semibold tracking-tight text-foreground">
              Bovue
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/trips/create"
              aria-label="创建行程"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-card/80 text-foreground/70 shadow-[0_6px_18px_rgb(0,0,0,0.05)] backdrop-blur-sm transition-all duration-200 hover:text-primary active:scale-95"
            >
              <Plus className="h-4 w-4" />
            </Link>
            <Link
              href="/profile"
              aria-label="个人中心"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-card/80 text-foreground/70 shadow-[0_6px_18px_rgb(0,0,0,0.05)] backdrop-blur-sm transition-all duration-200 hover:text-primary active:scale-95"
            >
              <UserRound className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {/* 问候 */}
        <section className="mt-7">
          <p className="text-[10px] font-light uppercase tracking-[0.35em] text-slate-400">
            Overview
          </p>
          <h1 className="mt-2 text-[28px] font-bold leading-tight tracking-tight text-foreground sm:text-3xl">
            数据概览
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-400">
            {keyword
              ? `「${keyword}」的搜索结果：${counts.all} 个行程`
              : "欢迎回来，这里是你的行程概况与最近动态"}
          </p>
        </section>

        <div className="mt-7 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-7">
            {/* 2x2 数据概览 */}
            <div className="grid grid-cols-2 gap-4">
              {stats.map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className={cn(
                      "rounded-3xl bg-card/85 p-4 backdrop-blur-sm transition-all duration-300 active:scale-[0.98] sm:p-5",
                      CARD_SHADOW,
                      CARD_HOVER,
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                          stat.tone,
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[11px] text-slate-400">
                          {stat.label}
                        </p>
                        <p className="mt-1 text-2xl font-bold leading-none tracking-tight tabular-nums text-foreground sm:text-3xl">
                          {stat.value}
                          <span className="ml-0.5 text-[11px] font-normal text-slate-400">
                            {stat.suffix}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 胶囊筛选 */}
            {counts.all > 0 ? (
              <TripFilters
                current={statusFilter ?? "all"}
                counts={counts}
                variant="capsule"
              />
            ) : null}

            {/* 行程列表 */}
            <section>
              <div className="mb-3 flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-foreground">
                    行程列表
                  </h2>
                  <p className="mt-1 text-[11px] text-slate-400">
                    共 {trips.length} 条，按创建时间倒序
                  </p>
                </div>
              </div>

              {trips.length === 0 ? (
                keyword ? (
                  <div
                    className={cn(
                      "rounded-3xl bg-card/85 px-6 py-14 text-center backdrop-blur-sm",
                      CARD_SHADOW,
                    )}
                  >
                    <p className="text-sm text-muted-foreground">
                      没有找到与「{keyword}」匹配的行程
                    </p>
                    <Button asChild variant="outline" size="sm" className="mt-4">
                      <Link href="/dashboard">查看全部行程</Link>
                    </Button>
                  </div>
                ) : counts.all === 0 ? (
                  <EmptyState />
                ) : (
                  <div
                    className={cn(
                      "rounded-3xl bg-card/85 px-6 py-14 text-center backdrop-blur-sm",
                      CARD_SHADOW,
                    )}
                  >
                    <p className="text-sm text-muted-foreground">
                      当前筛选下没有行程，换个状态看看？
                    </p>
                    <Button asChild variant="outline" size="sm" className="mt-4">
                      <Link href="/dashboard">查看全部行程</Link>
                    </Button>
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  {trips.map((trip) => {
                    const displayStatus = getTripDisplayStatus(
                      trip.status,
                      trip._count.itineraries,
                    );
                    const progress = tripProgress(trip.status);
                    return (
                      <article
                        key={trip.id}
                        className={cn(
                          "group rounded-3xl bg-card/85 p-4 backdrop-blur-sm transition-all duration-300 active:scale-[0.99] sm:p-5",
                          CARD_SHADOW,
                          CARD_HOVER,
                        )}
                      >
                        <div className="flex items-center gap-3.5">
                          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[hsl(var(--sky)/0.14)] text-lg font-semibold text-[hsl(var(--sky))]">
                            {trip.destination.slice(0, 1)}
                          </span>

                          <Link
                            href={`/trips/${trip.id}`}
                            className="min-w-0 flex-1"
                          >
                            <p className="truncate text-[15px] font-semibold leading-snug text-foreground sm:text-base">
                              {trip.title}
                            </p>
                            <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">
                                {trip.destination}
                              </span>
                            </p>
                          </Link>

                          <div className="flex shrink-0 items-center gap-1">
                            <TripRowActions
                              tripId={trip.id}
                              title={trip.title}
                              destination={trip.destination}
                            />
                            <Link
                              href={`/trips/${trip.id}`}
                              aria-label={`查看 ${trip.title}`}
                              className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary/80 text-primary transition-all duration-200 hover:bg-primary hover:text-primary-foreground active:scale-90"
                            >
                              <Navigation className="h-4 w-4" />
                            </Link>
                          </div>
                        </div>

                        <div className="mt-3.5 flex items-center justify-between gap-2 pl-[62px] text-[10px] text-slate-400">
                          <span className="flex items-center gap-1 truncate">
                            <CalendarDays className="h-3 w-3 shrink-0" />
                            {trip.startDate
                              ? formatDate(trip.startDate)
                              : "日期待定"}
                            <span className="text-slate-300">·</span>
                            {trip.days} 天
                          </span>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                              displayStatus.className,
                            )}
                          >
                            {displayStatus.label}
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-center gap-2 pl-[62px]">
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-emerald-500"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className="w-8 text-right text-[10px] tabular-nums text-slate-400">
                            {progress}%
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* 最近通知 */}
          <NotificationPanel items={notifications} />
        </div>
      </div>
    </div>
  );
}
