import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  geocodePlace,
  planRoute,
  type RouteLeg,
  type RouteMode,
} from "@/lib/amap/server";
import { amapErrorResponse } from "@/lib/amap/http";

const MODES: RouteMode[] = ["walking", "driving", "transit"];
const MAX_PLACES_PER_DAY = 8;

type LocalPlace = {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
};

export async function POST(
  request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const dayIndex = Number(body?.dayIndex);
  const mode = body?.mode as RouteMode;

  if (!Number.isInteger(dayIndex) || dayIndex < 1) {
    return NextResponse.json({ error: "dayIndex 不正确" }, { status: 400 });
  }
  if (!MODES.includes(mode)) {
    return NextResponse.json({ error: "路线方式不正确" }, { status: 400 });
  }

  const trip = await prisma.trip.findFirst({
    where: { id: params.id, userId: session.user.id },
    select: {
      destination: true,
      itineraries: {
        orderBy: { variantLabel: "asc" },
        select: { id: true, isSelected: true },
      },
    },
  });
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  const itinerary =
    trip.itineraries.find((item) => item.isSelected) ?? trip.itineraries[0];
  if (!itinerary) {
    return NextResponse.json({ error: "该行程还没有方案" }, { status: 400 });
  }

  const places = await prisma.place.findMany({
    where: { itineraryId: itinerary.id, dayIndex },
    orderBy: { sortOrder: "asc" },
    take: MAX_PLACES_PER_DAY,
    select: { id: true, name: true, lat: true, lng: true },
  });

  if (places.length < 2) {
    return NextResponse.json(
      { error: "当天可定位的地点不足 2 个，无法规划路线" },
      { status: 400 },
    );
  }

  try {
    const located: LocalPlace[] = [];
    for (const place of places) {
      if (typeof place.lat === "number" && typeof place.lng === "number") {
        located.push(place);
        continue;
      }
      const resolved = await geocodePlace(place.name, trip.destination);
      await prisma.place.update({
        where: { id: place.id },
        data: {
          lat: resolved.lat,
          lng: resolved.lng,
          address: resolved.address,
          amapPoiId: resolved.poiId,
        },
      });
      located.push({ ...place, lat: resolved.lat, lng: resolved.lng });
    }

    const points: [number, number][] = [];
    const legs: RouteLeg[] = [];
    let totalDistance = 0;
    let totalDuration = 0;

    for (let index = 0; index < located.length - 1; index += 1) {
      const from = located[index];
      const to = located[index + 1];
      if (
        from.lat === null ||
        from.lng === null ||
        to.lat === null ||
        to.lng === null
      ) {
        continue;
      }

      const leg = await planRoute(
        mode,
        { lng: from.lng, lat: from.lat },
        { lng: to.lng, lat: to.lat },
        trip.destination,
      );

      points.push(...leg.points);
      totalDistance += leg.distance;
      totalDuration += leg.duration;
      legs.push({
        from: from.name,
        to: to.name,
        distance: leg.distance,
        duration: leg.duration,
      });
    }

    if (points.length === 0) {
      return NextResponse.json(
        { error: "没有取到可用路线，请稍后重试" },
        { status: 502 },
      );
    }

    return NextResponse.json({
      dayIndex,
      mode,
      distance: totalDistance,
      duration: totalDuration,
      points,
      legs,
    });
  } catch (error) {
    return amapErrorResponse(error);
  }
}
