import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import {
  CalendarDays,
  CircleCheck,
  MapPin,
  Plus,
  Route,
  Sparkles,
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
import { PageBackdrop } from "@/components/layout/page-backdrop";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const STATUS_VALUES = Object.keys(TRIP_STATUS_META) as TripStatus[];

const STAT_TONES = {
  blue: {
    icon: "bg-[hsl(var(--sky)/0.12)] text-[hsl(var(--sky))]",
    glow: "bg-sky/25",
  },
  emerald: {
    icon: "bg-[hsl(var(--mint)/0.13)] text-[hsl(var(--mint))]",
    glow: "bg-mint/25",
  },
  amber: {
    icon: "bg-[hsl(var(--sun)/0.18)] text-[hsl(35_78%_36%)]",
    glow: "bg-sun/30",
  },
  violet: {
    icon: "bg-[hsl(var(--coral)/0.13)] text-[hsl(var(--coral))]",
    glow: "bg-coral/25",
  },
} as const;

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
      tone: STAT_TONES.amber,
    },
    {
      label: "累计规划天数",
      value: sumDays._sum.days ?? 0,
      suffix: "天",
      icon: CalendarDays,
      tone: STAT_TONES.violet,
    },
  ];

  return (
    <div className="relative isolate mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageBackdrop variant="map" />
      <div className="mb-7">
        <p className="eyebrow">Overview</p>
        <h1 className="page-title mt-1.5">数据概览</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {keyword
            ? `「${keyword}」的搜索结果：${counts.all} 个行程`
            : "欢迎回来，这里是你的行程概况与最近动态"}
        </p>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-5">
          {/* 统计卡片 */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <Card
                  key={stat.label}
                  className="relative overflow-hidden border-white/60 bg-card/65 backdrop-blur-md transition-all duration-300 hover:-translate-y-0.5 hover:border-white/80 hover:shadow-card-hover"
                >
                  <span
                    className={cn(
                      "pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full blur-2xl",
                      stat.tone.glow,
                    )}
                    aria-hidden
                  />
                  <CardContent className="relative flex items-center gap-3.5 p-4 sm:p-5">
                    <span
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl sm:h-11 sm:w-11",
                        stat.tone.icon,
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs text-muted-foreground">
                        {stat.label}
                      </p>
                      <p className="mt-1 text-[26px] font-semibold leading-none tracking-tight tabular-nums">
                        {stat.value}
                        <span className="ml-1 text-xs font-normal text-muted-foreground">
                          {stat.suffix}
                        </span>
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* 筛选 */}
          {counts.all > 0 ? (
            <TripFilters current={statusFilter ?? "all"} counts={counts} />
          ) : null}

          {/* 行程表格 */}
          {trips.length === 0 ? (
            keyword ? (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center gap-3 px-6 py-14 text-center">
                  <p className="text-sm text-muted-foreground">
                    没有找到与「{keyword}」匹配的行程
                  </p>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/dashboard">查看全部行程</Link>
                  </Button>
                </CardContent>
              </Card>
            ) : counts.all === 0 ? (
              <EmptyState />
            ) : (
              <Card className="border-dashed">
                <CardContent className="flex flex-col items-center gap-3 px-6 py-14 text-center">
                  <p className="text-sm text-muted-foreground">
                    当前筛选下没有行程，换个状态看看？
                  </p>
                  <Button asChild variant="outline" size="sm">
                    <Link href="/dashboard">查看全部行程</Link>
                  </Button>
                </CardContent>
              </Card>
            )
          ) : (
            <Card className="overflow-hidden border-white/60 bg-card/80 backdrop-blur-md">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4">
                <div>
                  <p className="text-sm font-semibold">行程列表</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    共 {trips.length} 条，按创建时间倒序
                  </p>
                </div>
                <Button asChild size="sm">
                  <Link href="/trips/create">
                    <Plus className="h-4 w-4" />
                    创建行程
                  </Link>
                </Button>
              </div>

              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-5">行程名称 / 目的地</TableHead>
                    <TableHead>出发日期</TableHead>
                    <TableHead>天数</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead className="pr-5 text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trips.map((trip) => {
                    const displayStatus = getTripDisplayStatus(
                      trip.status,
                      trip._count.itineraries,
                    );
                    return (
                      <TableRow key={trip.id}>
                        <TableCell className="pl-5">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/15 via-sky/15 to-mint/15 text-sm font-semibold text-primary ring-1 ring-primary/10">
                              {trip.destination.slice(0, 1)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {trip.title}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                                <MapPin className="h-3 w-3" />
                                {trip.destination}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                          {trip.startDate ? (
                            <span className="flex items-center gap-1.5">
                              <CalendarDays className="h-3.5 w-3.5" />
                              {formatDate(trip.startDate)}
                              {trip.endDate ? (
                                <span className="text-xs text-muted-foreground/70">
                                  至 {formatDate(trip.endDate)}
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <span className="text-muted-foreground/60">—</span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">
                          {trip.days} 天
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                              displayStatus.className,
                            )}
                          >
                            {displayStatus.label}
                          </span>
                        </TableCell>
                        <TableCell className="pr-5">
                          <TripRowActions
                            tripId={trip.id}
                            title={trip.title}
                            destination={trip.destination}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>

        {/* 右侧通知栏 */}
        <NotificationPanel items={notifications} />
      </div>
    </div>
  );
}
