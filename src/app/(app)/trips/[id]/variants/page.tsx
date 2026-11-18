import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft, CalendarDays, MapPin } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getBudgetLabel } from "@/lib/constants";
import { parseItineraryDays } from "@/lib/itinerary";
import { Button } from "@/components/ui/button";
import {
  VariantSelector,
} from "@/components/trip/variant-selector";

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
  if (trip.itineraries.length === 0) redirect(`/trips/${trip.id}`);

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

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-6">
        <Link href="/dashboard">
          <ArrowLeft className="h-4 w-4" />
          返回行程列表
        </Link>
      </Button>

      <div className="mb-7">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {trip.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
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
        <p className="mt-3 text-sm text-muted-foreground">
          AI 已生成 3 套差异化方案，重点看每日主题与适合人群，选一套查看逐日行程。
        </p>
      </div>

      <VariantSelector tripId={trip.id} variants={variants} />
    </div>
  );
}
