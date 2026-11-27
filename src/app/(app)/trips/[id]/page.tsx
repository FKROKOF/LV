import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft, CalendarDays, MapPin, Navigation, Wallet } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getBudgetLabel, getTripStatusMeta } from "@/lib/constants";
import { parseItineraryDays, splitSummary } from "@/lib/itinerary";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TripDetail } from "@/components/trip/trip-detail";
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

  const status = getTripStatusMeta(trip.status);
  const dayPlans = parseItineraryDays(itinerary.days);
  const { main, suitableFor } = splitSummary(itinerary.summary);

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

      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title">{trip.title}</h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
            {trip.origin ? (
              <span className="flex items-center gap-1.5">
                <Navigation className="h-4 w-4" />
                从 {trip.origin} 出发
              </span>
            ) : null}
            <span className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4" />
              {trip.destination}
            </span>
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-4 w-4" />
              {trip.days} 天
            </span>
            <span className="flex items-center gap-1.5">
              <Wallet className="h-4 w-4" />
              {getBudgetLabel(trip.budget)}
            </span>
            <span className="rounded-full border bg-primary/5 px-2.5 py-0.5 text-xs font-medium text-primary">
              方案 {itinerary.variantLabel}
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${status.className}`}
            >
              {status.label}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-1.5">
        <p className="text-sm leading-relaxed text-foreground">{main}</p>
        {suitableFor ? (
          <p className="text-xs text-muted-foreground">适合：{suitableFor}</p>
        ) : null}
      </div>

      <div className="mt-7">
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
        />
      </div>

      <div className="mt-8">
        <TripExpenses
          tripId={trip.id}
          tripTitle={trip.title}
          expenses={trip.expenses.map((expense) => ({
            id: expense.id,
            type: expense.type,
            title: expense.title,
            amount: expense.amount,
            category: expense.category,
            region: expense.region,
            payer: expense.payer,
            date: expense.date.toISOString(),
            note: expense.note,
          }))}
          headcount={trip.adults + trip.children}
          budgetAmount={trip.budgetAmount}
          defaultRegion={trip.destination}
          defaultPayer={session.user.name ?? "我"}
          defaultDate={new Date().toISOString().slice(0, 10)}
        />
      </div>
    </div>
  );
}
