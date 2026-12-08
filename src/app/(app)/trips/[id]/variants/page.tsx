import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  MapPin,
  RotateCcw,
} from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getBudgetLabel } from "@/lib/constants";
import { parseItineraryDays } from "@/lib/itinerary";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { VariantSelector } from "@/components/trip/variant-selector";
import { GenerationWaiting } from "@/components/trip/generation-waiting";

/** 超过这个时间仍未出结果，视为后台任务已经失败（函数最长 15 分钟，正常 20-60 秒） */
const GENERATION_TIMEOUT_MS = 5 * 60 * 1000;

export default async function VariantsPage({
  params,
}: {
  params: { id: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const trip = await prisma.trip.findFirst({
    where: { id: params.id, userId: session.user.id },
    select: {
      id: true,
      title: true,
      destination: true,
      days: true,
      budget: true,
      status: true,
      createdAt: true,
      itineraries: {
        orderBy: { variantLabel: "asc" },
        select: {
          id: true,
          variantLabel: true,
          summary: true,
          days: true,
          isSelected: true,
          _count: { select: { places: true } },
        },
      },
    },
  });

  if (!trip) notFound();

  const isGenerating = trip.status === "generating";
  const isFailed = trip.status === "failed";
  const isTimedOut =
    isGenerating && Date.now() - trip.createdAt.getTime() > GENERATION_TIMEOUT_MS;

  if (!isGenerating && !isFailed && trip.itineraries.length === 0) {
    redirect(`/trips/${trip.id}`);
  }

  const variants = trip.itineraries.map((itinerary) => ({
    id: itinerary.id,
    label: itinerary.variantLabel,
    summary: itinerary.summary,
    isSelected: itinerary.isSelected,
    placeCount: itinerary._count.places,
    days: parseItineraryDays(itinerary.days).map((day) => ({
      dayIndex: day.dayIndex,
      theme: day.theme,
    })),
  }));

  const description = isTimedOut
    ? "生成耗时超出预期，后台任务可能已中断。可以回到创建页重新生成。"
    : isFailed
      ? "AI 生成过程中出错，这次的行程没有产出方案。可以回到创建页重试。"
      : isGenerating
        ? "AI 正在生成 3 套差异化方案，完成后这里会自动显示。"
        : "AI 已生成 3 套差异化方案，重点看每日主题与适合人群，选一套查看逐日行程。";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-6">
        <Link href="/dashboard">
          <ArrowLeft className="h-4 w-4" />
          返回行程列表
        </Link>
      </Button>

      <div className="mb-7">
        <h1 className="page-title">{trip.title}</h1>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <MapPin className="h-4 w-4" />
            {trip.destination}
          </span>
          <span className="flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4" />
            {trip.days} 天
          </span>
          <span>{getBudgetLabel(trip.budget)}</span>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{description}</p>
      </div>

      {isTimedOut || isFailed ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-5 px-6 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[hsl(var(--destructive)/0.12)]">
              <AlertTriangle className="h-6 w-6 text-[hsl(var(--destructive))]" />
            </div>
            <div className="space-y-1.5">
              <p className="text-base font-medium">
                {isTimedOut ? "生成超时了" : "生成失败了"}
              </p>
              <p className="text-sm text-muted-foreground">
                本次没有产出方案，重新生成一次通常就能成功。
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button asChild>
                <Link href="/trips/create">
                  <RotateCcw className="h-4 w-4" />
                  重新生成
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/dashboard">返回行程列表</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : isGenerating ? (
        <GenerationWaiting
          startedAt={trip.createdAt.getTime()}
          days={trip.days}
        />
      ) : (
        <VariantSelector tripId={trip.id} variants={variants} />
      )}
    </div>
  );
}
