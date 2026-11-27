import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { History } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format";
import { loadTicketViews } from "@/lib/tickets-data";
import { Button } from "@/components/ui/button";
import { FootprintsMoments } from "@/components/footprints/footprints-moments";
import { PageBackdrop } from "@/components/layout/page-backdrop";
import type {
  FootprintPlace,
  FootprintRoute,
} from "@/components/footprints/types";

function tally(values: string[]) {
  const map = new Map<string, number>();
  values.forEach((value) => map.set(value, (map.get(value) ?? 0) + 1));
  return Array.from(map, ([label, count]) => ({ label, count })).sort(
    (a, b) => b.count - a.count,
  );
}

function geoKey(lat: number, lng: number) {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

export default async function FootprintsPage({
  searchParams,
}: {
  searchParams: { view?: string | string[]; city?: string | string[] };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const [checkIns, photos, trips] = await Promise.all([
    prisma.checkIn.findMany({
      where: { userId: session.user.id },
      orderBy: { visitDate: "asc" },
      select: {
        id: true,
        tripId: true,
        placeName: true,
        province: true,
        city: true,
        country: true,
        lat: true,
        lng: true,
        notes: true,
        visitDate: true,
        photos: true,
        trip: { select: { title: true, destination: true, transportMode: true } },
      },
    }),
    prisma.photoMeta.findMany({
      where: { trip: { userId: session.user.id } },
      orderBy: { takenAt: "asc" },
      select: {
        id: true,
        tripId: true,
        localDbKey: true,
        lat: true,
        lng: true,
        takenAt: true,
        locationName: true,
        trip: { select: { title: true, transportMode: true } },
      },
    }),
    prisma.trip.findMany({
      where: { userId: session.user.id },
      select: { id: true, distance: true, transportMode: true },
    }),
  ]);

  type PlaceAccumulator = FootprintPlace & { timestamp: number };
  const placeMap = new Map<string, PlaceAccumulator>();

  for (const item of checkIns) {
    const key = geoKey(item.lat, item.lng);
    const timestamp = new Date(item.visitDate).getTime();
    const existing = placeMap.get(key);

    if (existing) {
      if (item.notes.trim()) existing.notes.push(item.notes);
      existing.timestamp = Math.min(existing.timestamp, timestamp);
      continue;
    }

    placeMap.set(key, {
      id: key,
      name: item.placeName,
      lat: item.lat,
      lng: item.lng,
      tripId: item.tripId,
      tripTitle: item.trip.title,
      transportMode: item.trip.transportMode,
      dateLabel: formatDate(item.visitDate),
      notes: item.notes.trim() ? [item.notes] : [],
      photoKeys: [],
      photoCount: 0,
      timestamp,
    });
  }

  for (const photo of photos) {
    const key = geoKey(photo.lat, photo.lng);
    const timestamp = new Date(photo.takenAt).getTime();
    const existing = placeMap.get(key);

    if (existing) {
      existing.photoKeys.push(photo.localDbKey);
      existing.photoCount = existing.photoKeys.length;
      continue;
    }

    placeMap.set(key, {
      id: key,
      name: photo.locationName || "照片打卡",
      lat: photo.lat,
      lng: photo.lng,
      tripId: photo.tripId,
      tripTitle: photo.trip.title,
      transportMode: photo.trip.transportMode,
      dateLabel: formatDate(photo.takenAt),
      notes: [],
      photoKeys: [photo.localDbKey],
      photoCount: 1,
      timestamp,
    });
  }

  const places: FootprintPlace[] = Array.from(placeMap.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .map((place) => ({
      id: place.id,
      name: place.name,
      lat: place.lat,
      lng: place.lng,
      tripId: place.tripId,
      tripTitle: place.tripTitle,
      transportMode: place.transportMode,
      dateLabel: place.dateLabel,
      notes: place.notes,
      photoKeys: place.photoKeys,
      photoCount: place.photoCount,
    }));

  const routeMap = new Map<
    string,
    {
      tripId: string;
      transportMode: string;
      points: { lng: number; lat: number; date: number }[];
    }
  >();
  for (const item of checkIns) {
    const route = routeMap.get(item.tripId) ?? {
      tripId: item.tripId,
      transportMode: item.trip.transportMode,
      points: [],
    };
    route.points.push({
      lng: item.lng,
      lat: item.lat,
      date: new Date(item.visitDate).getTime(),
    });
    routeMap.set(item.tripId, route);
  }

  const routes: FootprintRoute[] = Array.from(routeMap.values())
    .filter((route) => route.points.length >= 2)
    .map((route) => ({
      tripId: route.tripId,
      transportMode: route.transportMode,
      path: route.points
        .sort((a, b) => a.date - b.date)
        .map((point) => [point.lng, point.lat] as [number, number]),
    }));

  const activeTripIds = new Set(places.map((place) => place.tripId));
  const totalDistance = trips
    .filter((trip) => activeTripIds.has(trip.id))
    .reduce((sum, trip) => sum + trip.distance, 0);

  const provinces = tally(checkIns.map((item) => item.province || "未标注省份"));
  const countries = tally(checkIns.map((item) => item.country || "中国"));
  const years = tally(
    checkIns.map((item) => String(new Date(item.visitDate).getFullYear())),
  ).sort((a, b) => Number(b.label) - Number(a.label));

  const latestVisit = checkIns[checkIns.length - 1]?.visitDate;
  const tickets = await loadTicketViews(session.user.id);

  // 照片墙：一条打卡一张卡片，无照片的记录用纯心得样式展示，按打卡时间倒序
  const gallery = [...checkIns]
    .sort((a, b) => new Date(b.visitDate).getTime() - new Date(a.visitDate).getTime())
    .map((item) => {
      let photos: string[] = [];
      try {
        const parsed = JSON.parse(item.photos);
        photos = Array.isArray(parsed)
          ? parsed.filter((value): value is string => typeof value === "string")
          : [];
      } catch {
        photos = [];
      }
      return {
        id: item.id,
        placeName: item.placeName,
        city: item.city?.trim() ?? "",
        date: item.visitDate.toISOString(),
        notes: item.notes?.trim() ?? "",
        photos,
      };
    })
    // 既没有照片也没有心得，没有可展示的回忆内容，不进入照片墙
    .filter((item) => item.photos.length > 0 || item.notes.length > 0);

  const viewParam = Array.isArray(searchParams.view)
    ? searchParams.view[0]
    : searchParams.view;
  const view =
    viewParam === "tickets"
      ? "tickets"
      : viewParam === "gallery"
        ? "gallery"
        : "map";
  const city = Array.isArray(searchParams.city)
    ? searchParams.city[0]
    : searchParams.city;

  return (
    <div className="relative isolate mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageBackdrop variant="routes" />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Moments</p>
          <h1 className="page-title mt-1.5">拾光</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            把去过的远方，一点点点亮在地图上
          </p>
        </div>
        {latestVisit ? (
          <p className="text-xs text-muted-foreground/80">
            最近打卡 · {formatDate(latestVisit)}
          </p>
        ) : null}
        <Button asChild variant="outline" size="sm" className="h-9 bg-card/80">
          <Link href="/footprints/timeline">
            <History className="h-4 w-4" />
            时间轴
          </Link>
        </Button>
      </div>

      <FootprintsMoments
        initialView={view}
        city={city}
        places={places}
        routes={routes}
        stats={{
          stations: places.length,
          distance: totalDistance,
          photos: photos.length,
        }}
        progress={{
          total: checkIns.length,
          provinces,
          countries,
          years,
        }}
        tickets={tickets}
        gallery={gallery}
      />
    </div>
  );
}
