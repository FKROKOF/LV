import { PrismaClient } from "@prisma/client";

/**
 * 清理「完成行程」旧逻辑批量写入的假打卡：
 * 无照片、有心得，且心得与该行程 Place.notes（AI 攻略备注）完全一致。
 *
 * 默认只预览，不删除；确认后加 --apply 执行删除。
 *   npx tsx scripts/cleanup-fake-checkins.ts
 *   npx tsx scripts/cleanup-fake-checkins.ts --apply
 */

const prisma = new PrismaClient();
const apply = process.argv.includes("--apply");

function photoCount(raw: string) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

async function main() {
  const checkIns = await prisma.checkIn.findMany({
    select: {
      id: true,
      tripId: true,
      placeName: true,
      notes: true,
      photos: true,
      visitDate: true,
    },
  });
  const places = await prisma.place.findMany({
    select: {
      name: true,
      notes: true,
      itinerary: { select: { tripId: true } },
    },
  });

  const placeNotes = new Map<string, Set<string>>();
  for (const place of places) {
    const key = `${place.itinerary.tripId}|${place.name.trim()}`;
    const notes = placeNotes.get(key) ?? new Set<string>();
    notes.add((place.notes ?? "").trim());
    placeNotes.set(key, notes);
  }

  const dirty = checkIns.filter((item) => {
    if (photoCount(item.photos) > 0) return false;
    const notes = item.notes.trim();
    if (!notes) return false;
    return (
      placeNotes
        .get(`${item.tripId}|${item.placeName.trim()}`)
        ?.has(notes) ?? false
    );
  });

  console.log(`待清理 ${dirty.length} 条（共 ${checkIns.length} 条打卡）`);
  for (const item of dirty) {
    console.log(
      `- ${item.placeName} · ${item.visitDate.toISOString().slice(0, 10)} · ${item.notes.slice(0, 24)}`,
    );
  }

  if (!apply) {
    console.log("当前为预览模式，确认无误后加 --apply 执行删除");
    return;
  }

  const result = await prisma.checkIn.deleteMany({
    where: { id: { in: dirty.map((item) => item.id) } },
  });
  console.log(`已删除 ${result.count} 条假打卡`);
}

main().finally(() => prisma.$disconnect());
