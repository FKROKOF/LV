import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import type { Prisma } from "@prisma/client";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  geocodePlace,
  isAmapConfigured,
  reverseGeocode,
} from "@/lib/amap/server";

export const maxDuration = 300;

function geoKey(lat: number, lng: number) {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

function validCoordinates(lat: number, lng: number) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function visitDateFor(startDate: Date | null, dayIndex: number) {
  const date = startDate ? new Date(startDate) : new Date();
  if (startDate) {
    date.setUTCDate(date.getUTCDate() + Math.max(0, dayIndex - 1));
  }
  return date;
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const userId = session.user.id;

  try {
    const trip = await prisma.trip.findFirst({
      where: { id: params.id, userId },
      select: {
        id: true,
        destination: true,
        startDate: true,
        status: true,
        checkIns: { select: { placeName: true } },
        photos: {
          select: { localDbKey: true, lat: true, lng: true },
        },
        itineraries: {
          orderBy: { variantLabel: "asc" },
          select: {
            id: true,
            isSelected: true,
            places: {
              orderBy: [{ dayIndex: "asc" }, { sortOrder: "asc" }],
              select: {
                name: true,
                notes: true,
                dayIndex: true,
                lat: true,
                lng: true,
              },
            },
          },
        },
      },
    });

    if (!trip) {
      return NextResponse.json({ error: "行程不存在" }, { status: 404 });
    }

    if (trip.status === "completed") {
      return NextResponse.json({
        alreadyCompleted: true,
        created: 0,
        skipped: 0,
        unresolved: [],
      });
    }

    const itinerary =
      trip.itineraries.find((item) => item.isSelected) ?? trip.itineraries[0];
    if (!itinerary) {
      return NextResponse.json(
        { error: "行程还没有可同步的方案" },
        { status: 400 },
      );
    }

    const photosByGeo = new Map<string, string[]>();
    for (const photo of trip.photos) {
      const key = geoKey(photo.lat, photo.lng);
      const keys = photosByGeo.get(key) ?? [];
      if (!keys.includes(photo.localDbKey)) keys.push(photo.localDbKey);
      photosByGeo.set(key, keys);
    }

    const existingNames = new Set(
      trip.checkIns.map((checkIn) => checkIn.placeName),
    );
    const queuedNames = new Set<string>();
    const unresolved: string[] = [];
    const records: Prisma.CheckInCreateManyInput[] = [];
    let skipped = 0;
    let lastAmapCallAt = 0;
    const amapConfigured = isAmapConfigured();

    // 批量高德调用保持串行，且相邻调用至少间隔 250ms。
    const paceAmapCall = async () => {
      const remaining = 250 - (Date.now() - lastAmapCallAt);
      if (remaining > 0) await wait(remaining);
      lastAmapCallAt = Date.now();
    };

    for (const place of itinerary.places) {
      const placeName = place.name.trim();
      if (!placeName) continue;

      if (existingNames.has(placeName) || queuedNames.has(placeName)) {
        skipped += 1;
        continue;
      }
      queuedNames.add(placeName);

      let coordinates =
        place.lat !== null &&
        place.lng !== null &&
        validCoordinates(place.lat, place.lng)
          ? { lat: place.lat, lng: place.lng }
          : null;

      if (!coordinates) {
        if (!amapConfigured) {
          unresolved.push(placeName);
          continue;
        }

        try {
          await paceAmapCall();
          const located = await geocodePlace(placeName, trip.destination);
          if (!validCoordinates(located.lat, located.lng)) {
            unresolved.push(placeName);
            continue;
          }
          coordinates = { lat: located.lat, lng: located.lng };
        } catch {
          unresolved.push(placeName);
          continue;
        }
      }

      let region = null;
      if (amapConfigured) {
        await paceAmapCall();
        region = await reverseGeocode(coordinates.lng, coordinates.lat).catch(
          () => null,
        );
      }

      records.push({
        userId,
        tripId: trip.id,
        placeName,
        province: region?.province ?? null,
        city: region?.city ?? trip.destination,
        country: region?.country || "中国",
        lat: coordinates.lat,
        lng: coordinates.lng,
        photos: JSON.stringify(
          photosByGeo.get(geoKey(coordinates.lat, coordinates.lng)) ?? [],
        ),
        notes: place.notes?.trim() ?? "",
        visitDate: visitDateFor(trip.startDate, place.dayIndex),
      });
    }

    // 网络请求完成后再次查重，并在同一事务中创建打卡和更新行程状态。
    const result = await prisma.$transaction(async (tx) => {
      const currentTrip = await tx.trip.findUnique({
        where: { id: trip.id },
        select: { status: true },
      });
      if (currentTrip?.status === "completed") {
        return { created: 0, skipped: records.length, alreadyCompleted: true };
      }

      const latestCheckIns = records.length
        ? await tx.checkIn.findMany({
            where: {
              userId,
              tripId: trip.id,
              placeName: { in: records.map((record) => record.placeName) },
            },
            select: { placeName: true },
          })
        : [];
      const latestNames = new Set(
        latestCheckIns.map((checkIn) => checkIn.placeName),
      );
      const pending = records.filter(
        (record) => !latestNames.has(record.placeName),
      );

      const created = pending.length
        ? await tx.checkIn.createMany({ data: pending })
        : { count: 0 };
      await tx.trip.update({
        where: { id: trip.id },
        data: { status: "completed", isVisited: true },
      });

      return {
        created: created.count,
        skipped: records.length - pending.length,
        alreadyCompleted: false,
      };
    });

    return NextResponse.json({
      alreadyCompleted: result.alreadyCompleted,
      created: result.created,
      skipped: skipped + result.skipped,
      unresolved,
    });
  } catch (error) {
    console.error("[trip-complete]", error);
    return NextResponse.json(
      { error: "完成行程失败，请稍后重试" },
      { status: 500 },
    );
  }
}
