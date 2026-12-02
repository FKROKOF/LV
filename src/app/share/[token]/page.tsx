import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { parseItineraryDays, splitSummary } from "@/lib/itinerary";
import { PublicTripView } from "@/components/trip/public-trip-view";

export const metadata: Metadata = {
  title: "只读行程分享 · Bovue",
  robots: { index: false, follow: false },
};

export default async function SharedTripPage({
  params,
}: {
  params: { token: string };
}) {
  if (!params.token) notFound();

  const trip = await prisma.trip.findUnique({
    where: { shareToken: params.token },
    select: {
      title: true,
      origin: true,
      destination: true,
      days: true,
      startDate: true,
      endDate: true,
      itineraries: {
        orderBy: [{ isSelected: "desc" }, { variantLabel: "asc" }],
        take: 1,
        select: {
          variantLabel: true,
          summary: true,
          days: true,
          places: {
            orderBy: [{ dayIndex: "asc" }, { sortOrder: "asc" }],
            select: {
              id: true,
              name: true,
              category: true,
              address: true,
              lat: true,
              lng: true,
            },
          },
        },
      },
    },
  });

  if (!trip) notFound();

  const itinerary = trip.itineraries[0];
  if (!itinerary) notFound();

  const dayPlans = parseItineraryDays(itinerary.days);
  const { main } = splitSummary(itinerary.summary);

  const mapPlaces = itinerary.places
    .filter(
      (place): place is typeof place & { lat: number; lng: number } =>
        typeof place.lat === "number" && typeof place.lng === "number",
    )
    .map((place) => ({
      id: place.id,
      name: place.name,
      lat: place.lat,
      lng: place.lng,
      address: place.address,
      category: place.category,
    }));

  const fallbackPlaces = itinerary.places
    .filter((place) => typeof place.lat !== "number" || typeof place.lng !== "number")
    .map((place) => ({ name: place.name, address: place.address }));

  return (
    <PublicTripView
      title={trip.title}
      summary={main}
      destination={trip.destination}
      origin={trip.origin}
      startDate={trip.startDate ? trip.startDate.toISOString() : null}
      endDate={trip.endDate ? trip.endDate.toISOString() : null}
      days={trip.days}
      variantLabel={itinerary.variantLabel}
      dayPlans={dayPlans}
      mapPlaces={mapPlaces}
      fallbackPlaces={fallbackPlaces}
    />
  );
}
