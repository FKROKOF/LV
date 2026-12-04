import type { Prisma } from "@prisma/client";

export class PhotoMetadataError extends Error {}

/** 本地照片 Key 必须绑定当前账号；外部 URL 与 data URL 不作为 IndexedDB Key 校验。 */
export function parseCheckInPhotoReferences(value: unknown, userId: string) {
  if (!Array.isArray(value)) return [];

  const photos: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") return null;
    const photo = raw.trim();
    const isLocal = photo.startsWith("photo_");
    const isData = photo.startsWith("data:image/") && photo.length <= 4_000_000;
    const isRemote = /^https?:\/\//i.test(photo) && photo.length <= 2048;

    if (isLocal) {
      if (!photo.startsWith(`photo_${userId}_`) || photo.length > 200) {
        return null;
      }
    } else if (!isData && !isRemote) {
      return null;
    }

    if (!photos.includes(photo)) photos.push(photo);
  }
  return photos;
}

export function readCheckInPhotoReferences(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

type SyncInput = {
  checkInId: string;
  tripId: string;
  userId: string;
  placeName: string;
  visitDate: Date;
  lat: number | null;
  lng: number | null;
  photos: string[];
};

/** 在同一事务内同步打卡照片元数据，并阻止跨账号、跨行程或跨打卡复用 Key。 */
export async function syncCheckInPhotoMetadata(
  tx: Prisma.TransactionClient,
  input: SyncInput,
) {
  const photos = Array.from(new Set(input.photos));

  await tx.photoMeta.deleteMany({
    where: {
      checkInId: input.checkInId,
      ...(photos.length > 0 ? { localDbKey: { notIn: photos } } : {}),
    },
  });
  if (photos.length === 0) return;

  const existing = await tx.photoMeta.findMany({
    where: { localDbKey: { in: photos } },
    select: {
      id: true,
      localDbKey: true,
      tripId: true,
      checkInId: true,
      trip: { select: { userId: true } },
    },
  });
  const existingByKey = new Map(existing.map((item) => [item.localDbKey, item]));

  for (const localDbKey of photos) {
    const record = existingByKey.get(localDbKey);
    if (
      record &&
      (record.trip.userId !== input.userId ||
        record.tripId !== input.tripId ||
        (record.checkInId !== null && record.checkInId !== input.checkInId))
    ) {
      throw new PhotoMetadataError("照片不属于当前行程，或已关联其他打卡");
    }

    const data = {
      checkInId: input.checkInId,
      lat: input.lat,
      lng: input.lng,
      takenAt: input.visitDate,
      locationName: input.placeName,
    };
    if (record) {
      await tx.photoMeta.update({ where: { id: record.id }, data });
    } else {
      await tx.photoMeta.create({
        data: { ...data, tripId: input.tripId, localDbKey },
      });
    }
  }
}
