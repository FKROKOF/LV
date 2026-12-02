import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  AmapUpstreamError,
  geocodePlace,
  planRoute,
  type RouteLeg,
  type RouteMode,
} from "@/lib/amap/server";
import { amapErrorResponse } from "@/lib/amap/http";
import { MAX_TIME_BLOCKS_PER_DAY } from "@/config/trip-rules";

const MODES: RouteMode[] = ["walking", "driving", "transit"];
// 同一天内两点直线距离超过该值时，视为坐标异常（通常是同名地点被地理编码到了别的城市）
const SUSPECT_DISTANCE_KM = 150;

type LocalPlace = {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
};

function distanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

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
    take: MAX_TIME_BLOCKS_PER_DAY,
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

    // 清理历史缓存里被同名地点带偏的坐标：先算当天坐标中位数，再对离群点重新做限城地理编码
    const centroid = {
      lat: median(located.map((place) => place.lat as number)),
      lng: median(located.map((place) => place.lng as number)),
    };
    for (const place of located) {
      const distance = distanceKm(
        { lat: place.lat as number, lng: place.lng as number },
        centroid,
      );
      if (distance <= SUSPECT_DISTANCE_KM) continue;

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
      place.lat = resolved.lat;
      place.lng = resolved.lng;
    }

    const points: [number, number][] = [];
    const legs: RouteLeg[] = [];
    let totalDistance = 0;
    let totalDuration = 0;
    let usedMode = mode;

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

      let leg;
      try {
        leg = await planRoute(
          mode,
          { lng: from.lng, lat: from.lat },
          { lng: to.lng, lat: to.lat },
          trip.destination,
        );
      } catch (error) {
        // 步行超出高德可规划距离（20803）时自动降级为驾车
        if (
          mode === "walking" &&
          error instanceof AmapUpstreamError &&
          error.infocode === "20803"
        ) {
          leg = await planRoute(
            "driving",
            { lng: from.lng, lat: from.lat },
            { lng: to.lng, lat: to.lat },
            trip.destination,
          );
          usedMode = "driving";
        } else {
          throw error;
        }
      }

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
      mode: usedMode,
      distance: totalDistance,
      duration: totalDuration,
      points,
      legs,
      notice:
        usedMode !== mode
          ? "当天地点距离较远，步行路线超出规划范围，已自动切换为驾车"
          : undefined,
    });
  } catch (error) {
    return amapErrorResponse(error);
  }
}
