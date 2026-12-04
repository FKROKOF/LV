import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { geocodePlace, type RouteMode } from "@/lib/amap/server";
import { planLegDetail } from "@/lib/amap/leg-detail";
import { parseLegCache, type LegCacheEntry } from "@/lib/amap/leg-types";

const MODES: RouteMode[] = ["walking", "driving", "transit"];

type LocatablePlace = {
  id: string;
  name: string;
  lat: number | null;
  lng: number | null;
};

type LegParams = { id: string; placeId: string };

async function handleLegRequest(
  request: Request,
  params: LegParams,
  loadOnMiss: boolean,
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const modeParam = searchParams.get("mode") ?? "walking";
  if (!MODES.includes(modeParam as RouteMode)) {
    return NextResponse.json({ error: "出行方式不合法" }, { status: 400 });
  }
  const mode = modeParam as RouteMode;

  const place = await prisma.place.findFirst({
    where: { id: params.placeId, itinerary: { trip: { id: params.id, userId: session.user.id } } },
    select: {
      id: true,
      name: true,
      lat: true,
      lng: true,
      dayIndex: true,
      sortOrder: true,
      transitDetails: true,
      itineraryId: true,
      itinerary: {
        select: { trip: { select: { destination: true } } },
      },
    },
  });
  if (!place) {
    return NextResponse.json({ error: "地点不存在" }, { status: 404 });
  }

  const next = await prisma.place.findFirst({
    where: {
      itineraryId: place.itineraryId,
      dayIndex: place.dayIndex,
      sortOrder: { gt: place.sortOrder },
    },
    orderBy: { sortOrder: "asc" },
    select: { id: true, name: true, lat: true, lng: true },
  });
  if (!next) {
    return NextResponse.json(
      { error: "这是当天最后一个地点，没有下一段路线" },
      { status: 400 },
    );
  }

  // 两种请求都可直接读缓存；只有显式 POST 会在未命中时调用高德并写入
  const cache = parseLegCache(place.transitDetails);
  if (cache && cache.toPlaceId === next.id) {
    const cachedDetail = cache.modes[mode];
    if (
      cachedDetail &&
      Array.isArray(cachedDetail.options) &&
      cachedDetail.options.length > 0
    ) {
      return NextResponse.json({ ...cachedDetail, cached: true });
    }
  }

  if (!loadOnMiss) {
    return NextResponse.json(
      { error: "路线尚未缓存", code: "CACHE_MISS" },
      { status: 404 },
    );
  }

  const destinationCity = place.itinerary.trip.destination;

  async function ensurePoint(item: LocatablePlace) {
    if (typeof item.lat === "number" && typeof item.lng === "number") {
      return { lng: item.lng, lat: item.lat };
    }
    const resolved = await geocodePlace(item.name, destinationCity);
    await prisma.place.update({
      where: { id: item.id },
      data: {
        lat: resolved.lat,
        lng: resolved.lng,
        address: resolved.address,
        amapPoiId: resolved.poiId,
      },
    });
    return { lng: resolved.lng, lat: resolved.lat };
  }

  try {
    const [origin, destination] = await Promise.all([
      ensurePoint(place),
      ensurePoint(next),
    ]);

    const detail = await planLegDetail(mode, origin, destination, destinationCity);

    const modes = cache && cache.toPlaceId === next.id ? cache.modes : {};
    const nextCache: LegCacheEntry = {
      toPlaceId: next.id,
      modes: { ...modes, [mode]: detail },
    };
    await prisma.place.update({
      where: { id: place.id },
      data: { transitDetails: JSON.stringify(nextCache) },
    });

    return NextResponse.json({ ...detail, cached: false });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "路线获取失败，请稍后再试";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function GET(
  request: Request,
  { params }: { params: LegParams },
) {
  return handleLegRequest(request, params, false);
}

export async function POST(
  request: Request,
  { params }: { params: LegParams },
) {
  return handleLegRequest(request, params, true);
}
