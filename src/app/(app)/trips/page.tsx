import { Suspense } from "react";
import { getServerSession } from "next-auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ImagePlus } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { TRIP_STATUS_META, type TripStatus } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { TripCard } from "@/components/trip/trip-card";
import { TripFilters } from "@/components/trip/trip-filters";
import { TripGallery, type GalleryTrip } from "@/components/trip/trip-gallery";
import { TripSearch } from "@/components/trip/trip-search";
import { EmptyState } from "@/components/trip/empty-state";
import { CreateTripFab } from "@/components/trip/create-trip-fab";
import { PageBackdrop } from "@/components/layout/page-backdrop";
import { Button } from "@/components/ui/button";

const STATUS_VALUES = Object.keys(TRIP_STATUS_META) as TripStatus[];

function matchesKeyword(
  trip: {
    title: string;
    destination: string;
    startDate: Date | null;
    endDate: Date | null;
  },
  keyword: string,
) {
  if (!keyword) return true;

  const needle = keyword.toLowerCase().replace(/\//g, "-");
  const haystack = [trip.title, trip.destination];

  if (trip.startDate) {
    haystack.push(
      trip.startDate.toISOString().slice(0, 10),
      formatDate(trip.startDate),
      `${trip.startDate.getFullYear()}年${trip.startDate.getMonth() + 1}月${trip.startDate.getDate()}日`,
    );
  }
  if (trip.endDate) {
    haystack.push(
      trip.endDate.toISOString().slice(0, 10),
      formatDate(trip.endDate),
    );
  }

  return haystack.some((part) =>
    part.toLowerCase().replace(/\//g, "-").includes(needle),
  );
}

export default async function TripsPage({
  searchParams,
}: {
  searchParams?: { status?: string; q?: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const statusFilter = STATUS_VALUES.find((value) => value === searchParams?.status);
  const keyword = searchParams?.q?.trim() ?? "";

  const [user, trips] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { viewMode: true },
    }),
    prisma.trip.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        destination: true,
        days: true,
        budget: true,
        status: true,
        createdAt: true,
        startDate: true,
        endDate: true,
        distance: true,
        transportMode: true,
        photos: {
          take: 1,
          orderBy: { takenAt: "asc" },
          select: { localDbKey: true },
        },
        itineraries: {
          select: {
            isSelected: true,
            _count: { select: { places: true } },
          },
        },
        _count: { select: { itineraries: true, checkIns: true, photos: true } },
      },
    }),
  ]);

  const viewMode = user?.viewMode === "pages" ? "pages" : "footprint";
  const keywordTrips = trips.filter((trip) => matchesKeyword(trip, keyword));

  const counts: Record<"all" | TripStatus, number> = {
    all: keywordTrips.length,
    generating: 0,
    pending_selection: 0,
    selected: 0,
    completed: 0,
    failed: 0,
  };
  keywordTrips.forEach((trip) => {
    if (trip.status in counts) counts[trip.status as TripStatus] += 1;
  });

  const visibleTrips = statusFilter
    ? keywordTrips.filter((trip) => trip.status === statusFilter)
    : keywordTrips;

  const galleryTrips: GalleryTrip[] = visibleTrips.map((trip) => ({
    id: trip.id,
    title: trip.title,
    destination: trip.destination,
    days: trip.days,
    status: trip.status,
    distance: trip.distance,
    transportMode: trip.transportMode,
    startDate: trip.startDate?.toISOString() ?? null,
    endDate: trip.endDate?.toISOString() ?? null,
    stationCount:
      trip.itineraries.find((itinerary) => itinerary.isSelected)?._count.places ??
      trip._count.checkIns,
    photoCount: trip._count.photos,
    coverKey: trip.photos[0]?.localDbKey ?? null,
  }));

  return (
    <div className="relative isolate mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <PageBackdrop variant="coast" />
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">My Trips</p>
          <h1 className="page-title mt-1.5">我的行程</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {keyword
              ? `「${keyword}」的搜索结果：${counts.all} 个行程`
              : `共 ${counts.all} 个行程，选择一个继续查看详情`}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="shrink-0 bg-card/80">
          <Link href="/trips/import">
            <ImagePlus className="h-4 w-4" />
            导入相册
          </Link>
        </Button>
      </div>

      <div className="mb-4">
        <Suspense fallback={null}>
          <TripSearch initialValue={keyword} />
        </Suspense>
      </div>

      {counts.all > 0 ? (
        <div className="mb-6">
          <TripFilters
            current={statusFilter ?? "all"}
            counts={counts}
            basePath="/trips"
            keyword={keyword}
          />
        </div>
      ) : null}

      {trips.length === 0 ? (
        <EmptyState />
      ) : visibleTrips.length === 0 ? (
        <div className="rounded-[20px] border border-border/70 bg-card px-6 py-14 text-center shadow-card">
          <p className="text-sm font-medium">没有找到匹配的行程</p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            试试其他旅行名称、城市或日期，例如「2026-10」。
          </p>
          {keyword ? (
            <Button asChild variant="outline" size="sm" className="mt-4">
              <Link href="/trips">清空搜索</Link>
            </Button>
          ) : null}
        </div>
      ) : viewMode === "pages" ? (
        <TripGallery trips={galleryTrips} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleTrips.map((trip) => (
            <TripCard
              key={trip.id}
              trip={{ ...trip, itineraryCount: trip._count.itineraries }}
            />
          ))}
        </div>
      )}

      <CreateTripFab />
    </div>
  );
}
