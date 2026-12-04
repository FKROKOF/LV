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
      tripId: true,
      placeName: true,
      photos: true,
      lat: true,
      lng: true,
      visitDate: true,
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
  if (body?.placeName !== undefined && !placeName) {
    return NextResponse.json({ error: "打卡地点不能为空" }, { status: 400 });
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

    const currentPhotos = readCheckInPhotoReferences(checkIn.photos);
    let syncedPhotos = currentPhotos;
    if (Array.isArray(body?.photos)) {
      const nextPhotos = parseCheckInPhotoReferences(
        body.photos,
        session.user.id,
      );
      const basePhotos = Array.isArray(body?.basePhotos)
        ? parseCheckInPhotoReferences(body.basePhotos, session.user.id)
        : currentPhotos;
      if (!nextPhotos || !basePhotos) {
        return NextResponse.json(
          { error: "照片数据不合法或不属于当前账号" },
          { status: 400 },
        );
      }

      const removedPhotos = new Set(
        basePhotos.filter((photo) => !nextPhotos.includes(photo)),
      );
      const addedPhotos = nextPhotos.filter(
        (photo) => !basePhotos.includes(photo),
      );

      // 三方合并：只应用本次新增与删除，不重放客户端的旧照片快照
      syncedPhotos = Array.from(
        new Set([
          ...currentPhotos.filter((photo) => !removedPhotos.has(photo)),
          ...addedPhotos,
        ]),
      );
      data.photos = JSON.stringify(syncedPhotos);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.checkIn.update({
        where: { id: checkIn.id },
        data,
        select: { id: true, placeName: true },
      });
      await syncCheckInPhotoMetadata(tx, {
        checkInId: checkIn.id,
        tripId: checkIn.tripId,
        userId: session.user.id,
        placeName: data.placeName ?? checkIn.placeName,
        visitDate: data.visitDate ?? checkIn.visitDate,
        lat: data.lat ?? checkIn.lat,
        lng: data.lng ?? checkIn.lng,
        photos: syncedPhotos,
      });
      return result;
    });

    return NextResponse.json({ checkIn: updated });
  } catch (error) {
    if (error instanceof PhotoMetadataError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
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
    select: {
      id: true,
      tripId: true,
      photos: true,
    },
  });
  if (!checkIn) {
    return NextResponse.json({ error: "足迹不存在" }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.checkIn.delete({ where: { id: checkIn.id } });
    await syncTripVisitState(checkIn.tripId, tx);
  });

  return NextResponse.json({
    ok: true,
    photoKeys: readCheckInPhotoReferences(checkIn.photos).filter((key) =>
      key.startsWith("photo_"),
    ),
  });
}
