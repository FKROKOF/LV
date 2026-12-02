import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { geocodePlace, reverseGeocode } from "@/lib/amap/server";
import { amapErrorResponse } from "@/lib/amap/http";
import {
  PhotoMetadataError,
  parseCheckInPhotoReferences,
  readCheckInPhotoReferences,
  syncCheckInPhotoMetadata,
} from "@/lib/photo-metadata";
import { syncTripVisitState } from "@/lib/trip-state";

function parseVisitDate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** 同一条打卡追加照片：保留已有照片并去重 */
function mergePhotos(raw: string, incoming: string[]) {
  return Array.from(
    new Set([...readCheckInPhotoReferences(raw), ...incoming]),
  );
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

    let lat: number | null;
    let lng: number | null;
    if (inputLat !== null && inputLng !== null) {
      lat = inputLat;
      lng = inputLng;
    } else if (existing) {
      // 更新已有打卡时沿用原坐标，地点未变化就不必再请求高德
      lat = existing.lat;
      lng = existing.lng;
    } else {
      // 与手动地点一致：地理编码失败时保留文字打卡，不阻塞保存
      const place = await geocodePlace(placeName, trip.destination).catch(
        () => null,
      );
      lat = place?.lat ?? null;
      lng = place?.lng ?? null;
    }
    const region =
      lat !== null &&
      lng !== null &&
      (!existing || (inputLat !== null && inputLng !== null))
        ? await reverseGeocode(lng, lat).catch(() => null)
        : null;
    const photos = parseCheckInPhotoReferences(body?.photos, session.user.id);
    if (!photos) {
      return NextResponse.json(
        { error: "照片数据不合法或不属于当前账号" },
        { status: 400 },
      );
    }

    if (existing) {
      const mergedPhotos = mergePhotos(existing.photos, photos);
      const checkIn = await prisma.$transaction(async (tx) => {
        const updated = await tx.checkIn.update({
          where: { id: existing.id },
          data: {
            photos: JSON.stringify(mergedPhotos),
            notes: notes || existing.notes,
            visitDate,
            lat,
            lng,
            province: region?.province ?? existing.province,
            city: region?.city ?? existing.city ?? trip.destination,
            country: region?.country || existing.country || "中国",
          },
          select: { id: true, placeName: true },
        });
        await syncCheckInPhotoMetadata(tx, {
          checkInId: existing.id,
          tripId: trip.id,
          userId: session.user.id,
          placeName,
          visitDate,
          lat,
          lng,
          photos: mergedPhotos,
        });
        await syncTripVisitState(trip.id, tx);
        return updated;
      });

      return NextResponse.json({ checkIn, updated: true });
    }

    const checkIn = await prisma.$transaction(async (tx) => {
      const created = await tx.checkIn.create({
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
      });
      await syncCheckInPhotoMetadata(tx, {
        checkInId: created.id,
        tripId: trip.id,
        userId: session.user.id,
        placeName,
        visitDate,
        lat,
        lng,
        photos,
      });
      await syncTripVisitState(trip.id, tx);
      return created;
    });

    return NextResponse.json({ checkIn, updated: false });
  } catch (error) {
    if (error instanceof PhotoMetadataError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return amapErrorResponse(error);
  }
}
