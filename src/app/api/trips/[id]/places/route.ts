import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { geocodePlace } from "@/lib/amap/server";
import {
  MAX_TIME_BLOCKS_PER_DAY,
  PLACE_CATEGORIES,
} from "@/config/trip-rules";
import { insertTimeBlock, parseItineraryDays } from "@/lib/itinerary";
import type { DayPlan, PlaceCategory, TimeBlock } from "@/lib/ai/schema";
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** 手动补充地点：同时写 Itinerary.days 的 JSON 与 Place 行，保持下标一致 */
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
  const name =
    typeof body?.name === "string" ? body.name.trim().slice(0, 60) : "";
  const rawCategory = typeof body?.category === "string" ? body.category : "";
  const rawTime = typeof body?.time === "string" ? body.time.trim() : "";
  const unsetTime = body?.unsetTime === true;
  const notes =
    typeof body?.notes === "string" ? body.notes.trim().slice(0, 500) : "";
  const rawRemove = Array.isArray(body?.removeIndexes)
    ? body.removeIndexes
    : [];

  if (!Number.isInteger(dayIndex) || dayIndex < 1) {
    return NextResponse.json({ error: "dayIndex 不正确" }, { status: 400 });
  }
  if (!name) {
    return NextResponse.json({ error: "请填写地点名称" }, { status: 400 });
  }
  if (!PLACE_CATEGORIES.includes(rawCategory as PlaceCategory)) {
    return NextResponse.json({ error: "地点类别不正确" }, { status: 400 });
  }
  if (!unsetTime && !rawTime) {
    return NextResponse.json(
      { error: "请填写时间或选择时间未定" },
      { status: 400 },
    );
  }
  if (rawTime && !TIME_PATTERN.test(rawTime)) {
    return NextResponse.json({ error: "时间格式不正确" }, { status: 400 });
  }

  const removeSet = new Set<number>();
  for (const value of rawRemove) {
    const index = Number(value);
    if (!Number.isInteger(index) || index < 0) {
      return NextResponse.json({ error: "要移除的地点不正确" }, { status: 400 });
    }
    removeSet.add(index);
  }

  const trip = await prisma.trip.findFirst({
    where: { id: params.id, userId: session.user.id },
    select: {
      id: true,
      destination: true,
      itineraries: {
        orderBy: { variantLabel: "asc" },
        select: { id: true, days: true, isSelected: true },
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

  const days = parseItineraryDays(itinerary.days);
  const day = days.find((item) => item.dayIndex === dayIndex);
  if (!day) {
    return NextResponse.json({ error: "当天不存在" }, { status: 400 });
  }

  const blocks = day.timeBlocks;
  for (const index of Array.from(removeSet)) {
    if (index >= blocks.length) {
      return NextResponse.json({ error: "要移除的地点不存在" }, { status: 400 });
    }
  }

  if (blocks.length - removeSet.size + 1 > MAX_TIME_BLOCKS_PER_DAY) {
    return NextResponse.json(
      {
        error: `当天安排已达上限（${MAX_TIME_BLOCKS_PER_DAY} 个），请选择要移除的地点`,
        code: "DAY_CAPACITY",
      },
      { status: 400 },
    );
  }

  // 地理编码失败（未配置 Key / 未找到 / 上游异常）时降级为文字地址，不阻塞保存
  let coords: {
    lat: number;
    lng: number;
    address: string | null;
    poiId: string | null;
  } | null = null;
  try {
    const resolved = await geocodePlace(name, trip.destination);
    coords = {
      lat: resolved.lat,
      lng: resolved.lng,
      address: resolved.address,
      poiId: resolved.poiId,
    };
  } catch {
    coords = null;
  }

  const existingPlaces = await prisma.place.findMany({
    where: { itineraryId: itinerary.id, dayIndex },
    select: { id: true, sortOrder: true },
  });
  const placeByOrder = new Map(
    existingPlaces.map((place) => [place.sortOrder, place]),
  );

  const kept = blocks
    .map((block, index) => ({ block, oldIndex: index }))
    .filter(({ oldIndex }) => !removeSet.has(oldIndex));

  // 按时间顺序插入（同刻排在同刻块之后；「未定」排在所有定时块之后）
  const newBlock: TimeBlock = {
    time: unsetTime ? "未定" : rawTime,
    activity: name,
    placeName: name,
    placeCategory: rawCategory as PlaceCategory,
    transportHint: "",
    notes,
    manual: true,
  };
  const { blocks: newBlocks, index: newSortOrder } = insertTimeBlock(
    kept.map(({ block }) => block),
    newBlock,
  );
  const entries = [...kept];
  entries.splice(newSortOrder, 0, { block: newBlock, oldIndex: -1 });

  // 仅原地点的下一地点发生变化时，其出站路段缓存才需要失效
  const invalidatedPlaceIds = entries.flatMap(({ oldIndex }, index) => {
    if (oldIndex < 0) return [];
    const oldNextIndex = oldIndex + 1 < blocks.length ? oldIndex + 1 : null;
    const newNextIndex =
      index + 1 < entries.length ? entries[index + 1].oldIndex : null;
    if (oldNextIndex === newNextIndex) return [];
    const place = placeByOrder.get(oldIndex);
    return place ? [place.id] : [];
  });

  const nextDays: DayPlan[] = days.map((item) =>
    item.dayIndex === dayIndex ? { ...item, timeBlocks: newBlocks } : item,
  );

  const created = await prisma.$transaction(async (tx) => {
    for (const index of Array.from(removeSet)) {
      const place = placeByOrder.get(index);
      if (place) await tx.place.delete({ where: { id: place.id } });
    }

    let order = 0;
    for (const { oldIndex } of entries) {
      if (oldIndex >= 0) {
        const place = placeByOrder.get(oldIndex);
        if (place && place.sortOrder !== order) {
          await tx.place.update({
            where: { id: place.id },
            data: { sortOrder: order },
          });
        }
      }
      order += 1;
    }

    const place = await tx.place.create({
      data: {
        itineraryId: itinerary.id,
        dayIndex,
        sortOrder: newSortOrder,
        name,
        category: rawCategory,
        notes: notes || null,
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        address: coords?.address ?? null,
        amapPoiId: coords?.poiId ?? null,
      },
      select: {
        id: true,
        dayIndex: true,
        sortOrder: true,
        name: true,
        category: true,
        notes: true,
        lat: true,
        lng: true,
        address: true,
      },
    });

    await tx.itinerary.update({
      where: { id: itinerary.id },
      data: { days: JSON.stringify(nextDays) },
    });

    if (invalidatedPlaceIds.length > 0) {
      await tx.place.updateMany({
        where: { id: { in: invalidatedPlaceIds } },
        data: { transitDetails: null },
      });
    }

    return place;
  });

  revalidatePath(`/trips/${trip.id}`);
  revalidatePath("/dashboard");

  return NextResponse.json({ place: created, geocoded: Boolean(coords) });
}
