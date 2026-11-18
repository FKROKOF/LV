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

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const checkIn = await prisma.checkIn.findFirst({
    where: { id: params.id, userId: session.user.id },
    select: {
      id: true,
      placeName: true,
      trip: { select: { destination: true } },
    },
  });
  if (!checkIn) {
    return NextResponse.json({ error: "足迹不存在" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const placeName =
    typeof body?.placeName === "string" ? body.placeName.trim().slice(0, 60) : "";
  const notes =
    typeof body?.notes === "string" ? body.notes.trim().slice(0, 500) : undefined;
  const visitDate = body?.visitDate ? parseVisitDate(body.visitDate) : undefined;

  if (body?.visitDate && !visitDate) {
    return NextResponse.json({ error: "打卡日期格式不正确" }, { status: 400 });
  }

  try {
    const data: {
      placeName?: string;
      notes?: string;
      visitDate?: Date;
      photos?: string;
      province?: string | null;
      city?: string | null;
      country?: string;
      lat?: number;
      lng?: number;
    } = {};

    // 地点未变化时沿用已有坐标，避免每次保存都依赖高德反查
    if (placeName && placeName !== checkIn.placeName) {
      const place = await geocodePlace(placeName, checkIn.trip.destination);
      const region = await reverseGeocode(place.lng, place.lat).catch(() => null);
      data.placeName = placeName;
      data.lat = place.lat;
      data.lng = place.lng;
      data.province = region?.province ?? null;
      data.city = region?.city ?? checkIn.trip.destination;
      data.country = region?.country || "中国";
    }
    if (notes !== undefined) data.notes = notes;
    if (visitDate) data.visitDate = visitDate;
    if (Array.isArray(body?.photos)) {
      data.photos = JSON.stringify(parsePhotos(body.photos));
    }

    const updated = await prisma.checkIn.update({
      where: { id: checkIn.id },
      data,
      select: { id: true, placeName: true },
    });

    return NextResponse.json({ checkIn: updated });
  } catch (error) {
    return amapErrorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const checkIn = await prisma.checkIn.findFirst({
    where: { id: params.id, userId: session.user.id },
    select: { id: true, tripId: true },
  });
  if (!checkIn) {
    return NextResponse.json({ error: "足迹不存在" }, { status: 404 });
  }

  await prisma.checkIn.delete({ where: { id: checkIn.id } });

  const remaining = await prisma.checkIn.count({
    where: { tripId: checkIn.tripId, userId: session.user.id },
  });
  await prisma.trip.update({
    where: { id: checkIn.tripId },
    data: { isVisited: remaining > 0 },
  });

  return NextResponse.json({ ok: true });
}
