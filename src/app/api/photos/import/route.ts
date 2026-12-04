import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { reverseGeocode } from "@/lib/amap/server";
import { syncTripVisitState } from "@/lib/trip-state";

const MAX_PHOTOS = 200;
const MAX_REVERSE_LOOKUPS = 12;

type PhotoInput = {
  localDbKey: string;
  lat: number;
  lng: number;
  takenAt: string;
};

function parsePhotos(value: unknown, userId: string): PhotoInput[] | null {
  if (!Array.isArray(value)) return null;

  const keyPrefix = `photo_${userId}_`;
  const photos: PhotoInput[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const raw = item as Record<string, unknown>;
    const localDbKey =
      typeof raw.localDbKey === "string" ? raw.localDbKey.trim() : "";
    const lat = Number(raw.lat);
    const lng = Number(raw.lng);
    const takenAt =
      typeof raw.takenAt === "string" ? new Date(raw.takenAt) : null;

    if (!localDbKey.startsWith(keyPrefix) || localDbKey.length > 200) {
      return null;
    }
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      return null;
    }
    if (!takenAt || Number.isNaN(takenAt.getTime())) return null;

    photos.push({
      localDbKey,
      lat,
      lng,
      takenAt: takenAt.toISOString(),
    });
  }

  return photos;
}

function parseDateOnly(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    matched?: { tripId?: unknown; photos?: unknown }[];
    newTrips?: { startDate?: unknown; endDate?: unknown; photos?: unknown }[];
  } | null;

  if (!body) {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  const matchedGroups: { tripId: string; photos: PhotoInput[] }[] = [];
  for (const group of body.matched ?? []) {
    const tripId = typeof group?.tripId === "string" ? group.tripId : "";
    const photos = parsePhotos(group?.photos, session.user.id);
    if (!tripId || !photos?.length) {
      return NextResponse.json({ error: "照片数据不完整" }, { status: 400 });
    }
    matchedGroups.push({ tripId, photos });
  }

  const newTripGroups: {
    startDate: Date;
    endDate: Date;
    photos: PhotoInput[];
  }[] = [];
  for (const group of body.newTrips ?? []) {
    const startDate = parseDateOnly(group?.startDate);
    const endDate = parseDateOnly(group?.endDate ?? group?.startDate);
    const photos = parsePhotos(group?.photos, session.user.id);
    if (!startDate || !endDate || !photos?.length) {
      return NextResponse.json({ error: "新建行程数据不完整" }, { status: 400 });
    }
    newTripGroups.push({ startDate, endDate, photos });
  }

  const totalPhotos =
    matchedGroups.reduce((sum, group) => sum + group.photos.length, 0) +
    newTripGroups.reduce((sum, group) => sum + group.photos.length, 0);

  if (totalPhotos === 0) {
    return NextResponse.json({ error: "没有可导入的照片" }, { status: 400 });
  }
  if (totalPhotos > MAX_PHOTOS) {
    return NextResponse.json(
      { error: `单次最多导入 ${MAX_PHOTOS} 张照片` },
      { status: 400 },
    );
  }

  const userTrips = await prisma.trip.findMany({
    where: { userId: session.user.id },
    select: { id: true },
  });
  const ownedTripIds = new Set(userTrips.map((trip) => trip.id));

  if (matchedGroups.some((group) => !ownedTripIds.has(group.tripId))) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  // 同一坐标范围内只反查一次，最多 12 次，避免触发高德配额
  const regionCache = new Map<string, { name: string; city: string } | null>();
  let reverseLookups = 0;

  async function resolveRegion(lat: number, lng: number) {
    const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    if (regionCache.has(cacheKey)) return regionCache.get(cacheKey) ?? null;
    if (reverseLookups >= MAX_REVERSE_LOOKUPS) return null;
    reverseLookups += 1;

    try {
      const region = await reverseGeocode(lng, lat);
      const city = region.city ?? region.province ?? "";
      const parts = Array.from(
        new Set(
          [region.province, region.city].filter(
            (part): part is string => Boolean(part),
          ),
        ),
      );
      const value = { name: parts.join(" "), city };
      regionCache.set(cacheKey, value);
      return value;
    } catch {
      regionCache.set(cacheKey, null);
      return null;
    }
  }

  // 先完成地名反查（网络请求放在数据库事务之外）
  const matchedRecords: {
    tripId: string;
    localDbKey: string;
    lat: number;
    lng: number;
    takenAt: Date;
    locationName: string;
  }[] = [];

  for (const group of matchedGroups) {
    for (const photo of group.photos) {
      const region = await resolveRegion(photo.lat, photo.lng);
      matchedRecords.push({
        tripId: group.tripId,
        localDbKey: photo.localDbKey,
        lat: photo.lat,
        lng: photo.lng,
        takenAt: new Date(photo.takenAt),
        locationName: region?.name ?? "",
      });
    }
  }

  const newTripPlans: {
    title: string;
    destination: string;
    days: number;
    startDate: Date;
    endDate: Date;
    records: {
      localDbKey: string;
      lat: number;
      lng: number;
      takenAt: Date;
      locationName: string;
    }[];
  }[] = [];

  for (const group of newTripGroups) {
    const first = group.photos[0];
    const region = await resolveRegion(first.lat, first.lng);
    const city = region?.city || "未知目的地";
    const day = group.startDate.getDate();
    const month = group.startDate.getMonth() + 1;
    const days =
      Math.round(
        (group.endDate.getTime() - group.startDate.getTime()) / 86_400_000,
      ) + 1;

    const records: {
      localDbKey: string;
      lat: number;
      lng: number;
      takenAt: Date;
      locationName: string;
    }[] = [];
    for (const photo of group.photos) {
      const photoRegion = await resolveRegion(photo.lat, photo.lng);
      records.push({
        localDbKey: photo.localDbKey,
        lat: photo.lat,
        lng: photo.lng,
        takenAt: new Date(photo.takenAt),
        locationName: photoRegion?.name ?? region?.name ?? "",
      });
    }

    newTripPlans.push({
      title: `${month}月${day}日 · ${city}旅行`,
      destination: city,
      days: Math.max(1, days),
      startDate: group.startDate,
      endDate: group.endDate,
      records,
    });
  }

  const allKeys = [
    ...matchedRecords.map((record) => record.localDbKey),
    ...newTripPlans.flatMap((plan) =>
      plan.records.map((record) => record.localDbKey),
    ),
  ];
  const existing = await prisma.photoMeta.findMany({
    where: { localDbKey: { in: allKeys } },
    select: { localDbKey: true },
  });
  const existingKeys = new Set(existing.map((item) => item.localDbKey));

  // 行程与照片元数据放在同一事务中，避免出现“行程已建、照片丢失”的半成品
  const result = await prisma.$transaction(async (tx) => {
    let imported = 0;

    const matchedPending = matchedRecords.filter(
      (record) => !existingKeys.has(record.localDbKey),
    );
    if (matchedPending.length > 0) {
      const created = await tx.photoMeta.createMany({ data: matchedPending });
      imported += created.count;
    }

    let createdTrips = 0;
    for (const plan of newTripPlans) {
      const pending = plan.records.filter(
        (record) => !existingKeys.has(record.localDbKey),
      );
      // 照片全部已导入过时不再重复建行程
      if (pending.length === 0) continue;

      const trip = await tx.trip.create({
        data: {
          userId: session.user.id,
          title: plan.title,
          destination: plan.destination,
          days: plan.days,
          budget: "comfort",
          preferences: "[]",
          status: "selected",
          startDate: plan.startDate,
          endDate: plan.endDate,
        },
        select: { id: true },
      });
      await syncTripVisitState(trip.id, tx);

      const created = await tx.photoMeta.createMany({
        data: pending.map((record) => ({ ...record, tripId: trip.id })),
      });
      imported += created.count;
      createdTrips += 1;
    }

    return { imported, createdTrips };
  });

  return NextResponse.json({
    imported: result.imported,
    skipped: allKeys.length - result.imported,
    createdTrips: result.createdTrips,
  });
}
