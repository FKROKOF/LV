import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { TRAVEL_PACE_OPTIONS, getTripDisplayStatus } from "@/lib/constants";
import { toDateKey } from "@/lib/format";
import { parseItineraryDays, splitSummary } from "@/lib/itinerary";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TripDetail } from "@/components/trip/trip-detail";
import { TripOverviewCard } from "@/components/trip/trip-overview";
import { TripBottomList } from "@/components/trip/trip-bottom-list";
import { buildTripReminders } from "@/lib/trip-reminders";
import { TripExpenses } from "@/components/expenses/trip-expenses";

function parsePhotos(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export default async function TripDetailPage({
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
      origin: true,
      destination: true,
      days: true,
      budget: true,
      budgetAmount: true,
      adults: true,
      children: true,
      status: true,
      startDate: true,
      endDate: true,
      travelPace: true,
      hotelDetails: true,
      hotelAddress: true,
      hotelNeed: true,
      checklistItems: {
        select: { isCompleted: true },
      },
      expenses: {
        orderBy: [{ date: "desc" }, { id: "desc" }],
      },
      checkIns: {
        select: {
          id: true,
          placeName: true,
          notes: true,
          visitDate: true,
          photos: true,
        },
      },
      itineraries: {
        orderBy: { variantLabel: "asc" },
        select: {
          id: true,
          variantLabel: true,
          summary: true,
          days: true,
          isSelected: true,
          places: {
            orderBy: [{ dayIndex: "asc" }, { sortOrder: "asc" }],
            select: {
              id: true,
              dayIndex: true,
              sortOrder: true,
              name: true,
              category: true,
              notes: true,
              lat: true,
              lng: true,
              address: true,
              transitDetails: true,
            },
          },
        },
      },
    },
  });

  if (!trip) notFound();

  const itinerary =
    trip.itineraries.find((item) => item.isSelected) ?? trip.itineraries[0];
  if (!itinerary) {
    // 后台还在生成，引导到带进度的方案页，避免看到空页面
    if (trip.status === "generating") redirect(`/trips/${trip.id}/variants`);
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-6">
          <Link href="/dashboard">
            <ArrowLeft className="h-4 w-4" />
            返回行程列表
          </Link>
        </Button>
        <Card>
          <CardContent className="px-6 py-14 text-center">
            <h1 className="text-lg font-medium">{trip.title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              这个行程还没有生成方案，返回列表重新创建即可。
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const status = getTripDisplayStatus(trip.status, trip.endDate);
  const dayPlans = parseItineraryDays(itinerary.days);
  const { main, suitableFor } = splitSummary(itinerary.summary);
  const paceLabel =
    TRAVEL_PACE_OPTIONS.find((option) => option.value === trip.travelPace)
      ?.label ?? "舒适适中";
  const expenseRows = trip.expenses.map((expense) => ({
    id: expense.id,
    type: expense.type,
    title: expense.title,
    amount: expense.amount,
    category: expense.category,
    region: expense.region,
    payer: expense.payer,
    date: expense.date.toISOString(),
    note: expense.note,
  }));
  const dayThemes = dayPlans.map((day) => ({
    dayIndex: day.dayIndex,
    theme: day.theme,
  }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href="/dashboard">
            <ArrowLeft className="h-4 w-4" />
            返回行程列表
          </Link>
        </Button>
        <Button asChild variant="link" size="sm" className="h-auto p-0">
          <Link href={`/trips/${trip.id}/variants`}>切换其他方案</Link>
        </Button>
      </div>

      <div className="mt-4">
        <TripOverviewCard
          title={trip.title}
          summary={main}
          suitableFor={suitableFor}
          origin={trip.origin}
          destination={trip.destination}
          startDate={trip.startDate ? trip.startDate.toISOString() : null}
          endDate={trip.endDate ? trip.endDate.toISOString() : null}
          days={trip.days}
          headcount={trip.adults + trip.children}
          paceLabel={paceLabel}
          budgetAmount={trip.budgetAmount}
          expenses={trip.expenses.map((expense) => ({
            type: expense.type,
            amount: expense.amount,
            category: expense.category,
          }))}
          dayThemes={dayThemes}
          statusLabel={status.label}
          variantLabel={itinerary.variantLabel}
        />
      </div>

      {trip.days > dayPlans.length ? (
        <Card className="mt-5 border-amber-200/80 bg-amber-50/70">
          <CardContent className="px-4 py-3 text-sm leading-relaxed text-amber-900">
            日期范围已调整为 {trip.days} 天，当前方案包含 {dayPlans.length} 天。
            多出的日期暂未安排，现有方案内容仍可正常查看；如需完整方案，请重新创建行程。
          </CardContent>
        </Card>
      ) : null}

      <div className="mt-5">
        <TripDetail
          tripId={trip.id}
          tripTitle={trip.title}
          tripStatus={trip.status}
          startDate={trip.startDate ? trip.startDate.toISOString() : null}
          destination={trip.destination}
          dayPlans={dayPlans}
          places={itinerary.places}
          checkIns={trip.checkIns.map((item) => ({
            id: item.id,
            placeName: item.placeName,
            notes: item.notes,
            visitDate: item.visitDate.toISOString(),
            photos: parsePhotos(item.photos),
          }))}
          hotelName={trip.hotelDetails}
        />
      </div>

      <div id="trip-expenses" className="mt-8 scroll-mt-24">
        <TripExpenses
          tripId={trip.id}
          tripTitle={trip.title}
          expenses={expenseRows}
          headcount={trip.adults + trip.children}
          budgetAmount={trip.budgetAmount}
          defaultRegion={trip.destination}
          defaultPayer={session.user.name ?? "我"}
          defaultDate={toDateKey(new Date())}
        />
      </div>

      <TripBottomList
        checklistDone={
          trip.checklistItems.filter((item) => item.isCompleted).length
        }
        checklistTotal={trip.checklistItems.length}
        hotelName={trip.hotelDetails}
        hotelAddress={trip.hotelAddress}
        hotelNeed={trip.hotelNeed}
        bookingItems={dayPlans.flatMap((day) =>
          day.timeBlocks
            .filter((block) => block.placeCategory === "transport")
            .map(
              (block) =>
                `D${day.dayIndex} ${block.time} · ${block.placeName || block.activity}`,
            ),
        )}
        reminders={buildTripReminders({
          hotelName: trip.hotelDetails,
          checklistDone: trip.checklistItems.filter((item) => item.isCompleted)
            .length,
          checklistTotal: trip.checklistItems.length,
          startDate: trip.startDate ? trip.startDate.toISOString() : null,
          endDate: trip.endDate ? trip.endDate.toISOString() : null,
          status: trip.status,
        })}
      />
    </div>
  );
}
