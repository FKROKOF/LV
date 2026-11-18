import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { geocodePlace, reverseGeocode } from "@/lib/amap/server";
import { amapErrorResponse } from "@/lib/amap/http";

function parseVisitDate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parsePhotos(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => {
      // IndexedDB Key（照片存本机）或网络 / data URL
      if (item.startsWith("photo_")) return item.length <= 80;
      if (item.startsWith("data:image/")) return item.length <= 4_000_000;
      return /^https?:\/\//i.test(item) && item.length <= 2048;
    });
}

function readPhotos(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

/** 同一条打卡追加照片：保留已有照片并去重 */
function mergePhotos(raw: string, incoming: string[]) {
  return Array.from(new Set([...readPhotos(raw), ...incoming]));
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const tripId = typeof body?.tripId === "string" ? body.tripId : "";
  const placeName =
    typeof body?.placeName === "string" ? body.placeName.trim().slice(0, 60) : "";
  const notes =
    typeof body?.notes === "string" ? body.notes.trim().slice(0, 500) : "";
  const visitDate = parseVisitDate(body?.visitDate);
  const syncByPlace = body?.syncByPlace === true;
  const inputLat =
    typeof body?.lat === "number" && Number.isFinite(body.lat) ? body.lat : null;
  const inputLng =
    typeof body?.lng === "number" && Number.isFinite(body.lng) ? body.lng : null;

  if (!tripId || !placeName || !visitDate) {
    return NextResponse.json(
      { error: "请填写所属行程、地点名称与打卡日期" },
      { status: 400 },
    );
  }

  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId: session.user.id },
    select: { id: true, destination: true },
  });
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  try {
    // 行程详情页：按 tripId + placeName 查找已有打卡，存在则更新而不是重复新建
    const existing = syncByPlace
      ? await prisma.checkIn.findFirst({
          where: { userId: session.user.id, tripId: trip.id, placeName },
          select: {
            id: true,
            photos: true,
            notes: true,
            lat: true,
            lng: true,
            province: true,
            city: true,
            country: true,
          },
        })
      : null;

    let lat: number;
    let lng: number;
    if (inputLat !== null && inputLng !== null) {
      lat = inputLat;
      lng = inputLng;
    } else if (existing) {
      // 更新已有打卡时沿用原坐标，地点未变化就不必再请求高德
      lat = existing.lat;
      lng = existing.lng;
    } else {
      const place = await geocodePlace(placeName, trip.destination);
      lat = place.lat;
      lng = place.lng;
    }
    const region =
      !existing || (inputLat !== null && inputLng !== null)
        ? await reverseGeocode(lng, lat).catch(() => null)
        : null;
    const photos = parsePhotos(body?.photos);

    if (existing) {
      const [checkIn] = await prisma.$transaction([
        prisma.checkIn.update({
          where: { id: existing.id },
          data: {
            photos: JSON.stringify(mergePhotos(existing.photos, photos)),
            notes: notes || existing.notes,
            visitDate,
            lat,
            lng,
            province: region?.province ?? existing.province,
            city: region?.city ?? existing.city ?? trip.destination,
            country: region?.country || existing.country || "中国",
          },
          select: { id: true, placeName: true },
        }),
        prisma.trip.update({
          where: { id: trip.id },
          data: { isVisited: true },
        }),
      ]);

      return NextResponse.json({ checkIn, updated: true });
    }

    const [checkIn] = await prisma.$transaction([
      prisma.checkIn.create({
        data: {
          userId: session.user.id,
          tripId: trip.id,
          placeName,
          province: region?.province ?? null,
          city: region?.city ?? trip.destination,
          country: region?.country || "中国",
          lat,
          lng,
          notes,
          photos: JSON.stringify(photos),
          visitDate,
        },
        select: { id: true, placeName: true },
      }),
      prisma.trip.update({
        where: { id: trip.id },
        data: { isVisited: true },
      }),
    ]);

    return NextResponse.json({ checkIn, updated: false });
  } catch (error) {
    return amapErrorResponse(error);
  }
}
