import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { geocodePlace } from "@/lib/amap/server";
import { PLACE_CATEGORIES } from "@/config/trip-rules";
import { insertTimeBlock, parseItineraryDays } from "@/lib/itinerary";
import type { DayPlan, PlaceCategory, TimeBlock } from "@/lib/ai/schema";
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

type OwnedPlace = {
  id: string;
  itineraryId: string;
  dayIndex: number;
  sortOrder: number;
  name: string;
  category: string;
  notes: string | null;
  itinerary: {
    id: string;
    days: string;
    trip: { destination: string };
  };
};

async function findOwnedPlace(placeId: string, tripId: string, userId: string) {
  const place = (await prisma.place.findFirst({
    where: {
      id: placeId,
      itinerary: { tripId, trip: { userId } },
    },
    select: {
      id: true,
      itineraryId: true,
      dayIndex: true,
      sortOrder: true,
      name: true,
      category: true,
      notes: true,
      itinerary: {
        select: {
          id: true,
          days: true,
          trip: { select: { destination: true } },
        },
      },
    },
  })) as OwnedPlace | null;

  if (!place) return { place: null, days: [] as DayPlan[], block: null };

  const days = parseItineraryDays(place.itinerary.days);
  const day = days.find((item) => item.dayIndex === place.dayIndex);
  const block = day?.timeBlocks[place.sortOrder] ?? null;
  return { place, days, block };
}

/** 编辑手动补充的地点；AI 生成的时间块不可编辑 */
export async function PATCH(
  request: Request,
  { params }: { params: { id: string; placeId: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const { place, days, block } = await findOwnedPlace(
    params.placeId,
    params.id,
    session.user.id,
  );
  if (!place) {
    return NextResponse.json({ error: "地点不存在" }, { status: 404 });
  }
  if (!block || block.manual !== true) {
    return NextResponse.json(
      { error: "该地点由方案生成，暂不支持修改" },
      { status: 400 },
    );
  }

  const body = await request.json().catch(() => null);
  const name =
    typeof body?.name === "string"
      ? body.name.trim().slice(0, 60)
      : undefined;
  const rawCategory =
    typeof body?.category === "string" ? body.category : undefined;
  const rawTime = typeof body?.time === "string" ? body.time.trim() : undefined;
  const notes =
    typeof body?.notes === "string"
      ? body.notes.trim().slice(0, 500)
      : undefined;

  if (name !== undefined && !name) {
    return NextResponse.json({ error: "请填写地点名称" }, { status: 400 });
  }
  if (
    rawCategory !== undefined &&
    !PLACE_CATEGORIES.includes(rawCategory as PlaceCategory)
  ) {
    return NextResponse.json({ error: "地点类别不正确" }, { status: 400 });
  }
  if (rawTime && !TIME_PATTERN.test(rawTime)) {
    return NextResponse.json({ error: "时间格式不正确" }, { status: 400 });
  }

  const nextName = name ?? place.name;
  const nextCategory =
    (rawCategory as PlaceCategory | undefined) ??
    (block.placeCategory as PlaceCategory);
  const nextTime = rawTime !== undefined ? rawTime || "未定" : block.time;
  const nextNotes = notes !== undefined ? notes : block.notes;
  const nameChanged = nextName !== place.name;

  // 名称变化才重新解析坐标；未变化沿用原坐标，避免多余高德调用
  let coords: {
    lat: number;
    lng: number;
    address: string | null;
    poiId: string | null;
  } | null = null;
  if (nameChanged) {
    try {
      const resolved = await geocodePlace(nextName, place.itinerary.trip.destination);
      coords = {
        lat: resolved.lat,
        lng: resolved.lng,
        address: resolved.address,
        poiId: resolved.poiId,
      };
    } catch {
      coords = null;
    }
  }

  const updatedBlock: TimeBlock = {
    ...block,
    time: nextTime,
    activity: nextName,
    placeName: nextName,
    placeCategory: nextCategory,
    notes: nextNotes,
    manual: true,
  };

  // 时间被修改时按新时刻重新插入，保持时间线有序；其余块相对顺序不变
  const timeChanged = nextTime !== block.time;
  const currentDay = days.find((day) => day.dayIndex === place.dayIndex);
  let newSortOrder = place.sortOrder;
  let reindex: { oldIndex: number; newIndex: number }[] = [];
  let siblings: { id: string; sortOrder: number }[] = [];

  let nextDays: DayPlan[];
  if (timeChanged && currentDay) {
    const entries = currentDay.timeBlocks
      .map((item, oldIndex) => ({ item, oldIndex }))
      .filter(({ oldIndex }) => oldIndex !== place.sortOrder);
    const { blocks: newBlocks, index } = insertTimeBlock(
      entries.map(({ item }) => item),
      updatedBlock,
    );
    entries.splice(index, 0, { item: updatedBlock, oldIndex: place.sortOrder });
    newSortOrder = index;
    reindex = entries.map((entry, newIndex) => ({
      oldIndex: entry.oldIndex,
      newIndex,
    }));
    nextDays = days.map((day) =>
      day.dayIndex === place.dayIndex ? { ...day, timeBlocks: newBlocks } : day,
    );
    siblings = await prisma.place.findMany({
      where: { itineraryId: place.itineraryId, dayIndex: place.dayIndex },
      select: { id: true, sortOrder: true },
    });
  } else {
    nextDays = days.map((day) => {
      if (day.dayIndex !== place.dayIndex) return day;
      return {
        ...day,
        timeBlocks: day.timeBlocks.map((item, index) =>
          index === place.sortOrder ? updatedBlock : item,
        ),
      };
    });
  }

  // 移动仅影响相邻关系变化的路段；改名还需使原入站与当前出站缓存失效
  const invalidatedPlaceIds = new Set<string>();
  if (nameChanged) invalidatedPlaceIds.add(place.id);
  if (timeChanged && currentDay) {
    for (const entry of reindex) {
      const oldNextIndex =
        entry.oldIndex + 1 < currentDay.timeBlocks.length
          ? entry.oldIndex + 1
          : null;
      const newNextIndex = reindex[entry.newIndex + 1]?.oldIndex ?? null;
      const nextPlaceRenamed =
        nameChanged && newNextIndex === place.sortOrder;
      if (oldNextIndex === newNextIndex && !nextPlaceRenamed) continue;
      const sibling = siblings.find(
        (item) => item.sortOrder === entry.oldIndex,
      );
      if (sibling) invalidatedPlaceIds.add(sibling.id);
    }
  } else if (nameChanged) {
    const previous = await prisma.place.findFirst({
      where: {
        itineraryId: place.itineraryId,
        dayIndex: place.dayIndex,
        sortOrder: place.sortOrder - 1,
      },
      select: { id: true },
    });
    if (previous) invalidatedPlaceIds.add(previous.id);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const updatedPlace = await tx.place.update({
      where: { id: place.id },
      data: {
        name: nextName,
        category: nextCategory,
        notes: nextNotes || null,
        sortOrder: newSortOrder,
        ...(nameChanged
          ? {
              lat: coords?.lat ?? null,
              lng: coords?.lng ?? null,
              address: coords?.address ?? null,
              amapPoiId: coords?.poiId ?? null,
            }
          : {}),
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

    for (const entry of reindex) {
      if (entry.oldIndex === place.sortOrder) continue;
      if (entry.oldIndex === entry.newIndex) continue;
      const sibling = siblings.find(
        (item) => item.sortOrder === entry.oldIndex,
      );
      if (sibling) {
        await tx.place.update({
          where: { id: sibling.id },
          data: { sortOrder: entry.newIndex },
        });
      }
    }

    await tx.itinerary.update({
      where: { id: place.itinerary.id },
      data: { days: JSON.stringify(nextDays) },
    });

    if (invalidatedPlaceIds.size > 0) {
      await tx.place.updateMany({
        where: { id: { in: Array.from(invalidatedPlaceIds) } },
        data: { transitDetails: null },
      });
    }

    return updatedPlace;
  });

  revalidatePath(`/trips/${params.id}`);
  revalidatePath("/dashboard");

  return NextResponse.json({ place: updated, geocoded: Boolean(coords) });
}

/** 删除时间线地点（AI 生成与手动新增均可）；已有打卡作为历史足迹保留 */
export async function DELETE(
  _request: Request,
  { params }: { params: { id: string; placeId: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const { place, days, block } = await findOwnedPlace(
    params.placeId,
    params.id,
    session.user.id,
  );
  if (!place) {
    return NextResponse.json({ error: "地点不存在" }, { status: 404 });
  }
  if (!block) {
    return NextResponse.json({ error: "时间线数据不一致" }, { status: 400 });
  }

  const nextDays: DayPlan[] = days.map((day) => {
    if (day.dayIndex !== place.dayIndex) return day;
    return {
      ...day,
      timeBlocks: day.timeBlocks.filter(
        (_item, index) => index !== place.sortOrder,
      ),
    };
  });

  const siblings = await prisma.place.findMany({
    where: { itineraryId: place.itineraryId, dayIndex: place.dayIndex },
    select: { id: true, sortOrder: true },
  });
  const previousPlace = siblings.find(
    (sibling) => sibling.sortOrder === place.sortOrder - 1,
  );

  await prisma.$transaction(async (tx) => {
    await tx.place.delete({ where: { id: place.id } });

    for (const sibling of siblings) {
      if (sibling.id === place.id) continue;
      if (sibling.sortOrder > place.sortOrder) {
        await tx.place.update({
          where: { id: sibling.id },
          data: { sortOrder: sibling.sortOrder - 1 },
        });
      }
    }

    await tx.itinerary.update({
      where: { id: place.itinerary.id },
      data: { days: JSON.stringify(nextDays) },
    });

    // 仅原前驱的下一地点发生变化，其余当天缓存继续保留
    if (previousPlace) {
      await tx.place.update({
        where: { id: previousPlace.id },
        data: { transitDetails: null },
      });
    }
  });

  revalidatePath(`/trips/${params.id}`);
  revalidatePath("/dashboard");

  return NextResponse.json({ ok: true });
}
