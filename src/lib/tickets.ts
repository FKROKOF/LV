/**
 * 城市票根聚合工具
 * 只做纯计算：把 CheckIn 按城市归并成票根所需的统计数据，
 * 再合并用户在 CityTicket 中写下的专属备注。
 */

export const MAX_CITY_TICKET_NOTES = 500;
export const UNKNOWN_CITY = "未归类城市";

export type TicketCheckInInput = {
  city: string | null;
  province: string | null;
  country: string | null;
  lat: number;
  lng: number;
  visitDate: Date;
  photos: string;
  trip?: { destination: string | null } | null;
};

export type CityTicketNoteInput = {
  cityName: string;
  notes: string;
  updatedAt: Date;
};

export type CityTicketSummary = {
  cityName: string;
  region: string; // 省 / 直辖市，用于「按地区」
  country: string;
  firstVisitDate: string; // ISO
  lastVisitDate: string; // ISO
  totalCheckIns: number;
  totalPhotos: number;
  distanceKm: number; // 按到访顺序累加的城市内移动距离
  photoKeys: string[];
  customNotes: string;
  noteUpdatedAt: string | null; // ISO
  ticketNo: string; // 形如 "No. 0294"
};

export function normalizeCityName(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/** 城市名优先级：CheckIn.city → 行程目的地 → 省份 → 未归类 */
function resolveCityName(checkIn: TicketCheckInInput) {
  return (
    normalizeCityName(checkIn.city) ??
    normalizeCityName(checkIn.trip?.destination) ??
    normalizeCityName(checkIn.province) ??
    UNKNOWN_CITY
  );
}

/** photos 字段是 JSON 字符串，取出其中的照片 Key / 地址 */
export function parseTicketPhotos(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
  } catch {
    return [];
  }
}

export function countTicketPhotos(raw: string) {
  return parseTicketPhotos(raw).length;
}

/** djb2 字符串哈希，用于票号与封面渐变，保证同一城市稳定 */
export function cityHash(value: string) {
  let hash = 5381;
  const key = value.trim();
  for (let index = 0; index < key.length; index += 1) {
    hash = ((hash << 5) + hash + key.charCodeAt(index)) >>> 0;
  }
  return hash;
}

/** 由城市名生成稳定的四位票根编号，同一城市每次展示一致 */
export function ticketNoForCity(cityName: string) {
  return `No. ${String(cityHash(cityName) % 10000).padStart(4, "0")}`;
}

function hasCoordinate(lat: number, lng: number) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(Math.abs(lat) < 0.000001 && Math.abs(lng) < 0.000001)
  );
}

/** 两点球面距离（km） */
function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
) {
  const radius = 6371;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * radius * Math.asin(Math.min(1, Math.sqrt(h)));
}

type TicketAccumulator = {
  cityName: string;
  region: string;
  country: string;
  firstVisit: number;
  lastVisit: number;
  totalCheckIns: number;
  totalPhotos: number;
  distanceKm: number;
  lastPoint: { lat: number; lng: number } | null;
  photoKeys: string[];
};

/**
 * 按城市归并 CheckIn。
 * 传入的 checkIns 应按 visitDate 升序，里程才符合实际到访顺序。
 */
export function buildCityTickets(
  checkIns: TicketCheckInInput[],
  notes: CityTicketNoteInput[],
): CityTicketSummary[] {
  const accumulator = new Map<string, TicketAccumulator>();

  for (const checkIn of checkIns) {
    const cityName = resolveCityName(checkIn);
    const visited = new Date(checkIn.visitDate).getTime();
    const photoKeys = parseTicketPhotos(checkIn.photos);
    const point = hasCoordinate(checkIn.lat, checkIn.lng)
      ? { lat: checkIn.lat, lng: checkIn.lng }
      : null;
    const existing = accumulator.get(cityName);

    if (existing) {
      existing.firstVisit = Math.min(existing.firstVisit, visited);
      existing.lastVisit = Math.max(existing.lastVisit, visited);
      existing.totalCheckIns += 1;
      existing.totalPhotos += photoKeys.length;
      existing.photoKeys.push(...photoKeys);
      if (!existing.region) {
        existing.region = normalizeCityName(checkIn.province) ?? "";
      }
      if (!existing.country) {
        existing.country = normalizeCityName(checkIn.country) ?? "";
      }
      if (existing.lastPoint && point) {
        existing.distanceKm += haversineKm(existing.lastPoint, point);
      }
      existing.lastPoint = point ?? existing.lastPoint;
      continue;
    }

    accumulator.set(cityName, {
      cityName,
      region: normalizeCityName(checkIn.province) ?? "",
      country: normalizeCityName(checkIn.country) ?? "中国",
      firstVisit: visited,
      lastVisit: visited,
      totalCheckIns: 1,
      totalPhotos: photoKeys.length,
      distanceKm: 0,
      lastPoint: point,
      photoKeys: [...photoKeys],
    });
  }

  const noteMap = new Map(notes.map((note) => [note.cityName, note]));

  return Array.from(accumulator.values())
    .map((item) => {
      const note = noteMap.get(item.cityName);
      return {
        cityName: item.cityName,
        region: item.region || "中国",
        country: item.country || "中国",
        firstVisitDate: new Date(item.firstVisit).toISOString(),
        lastVisitDate: new Date(item.lastVisit).toISOString(),
        totalCheckIns: item.totalCheckIns,
        totalPhotos: item.totalPhotos,
        distanceKm: Math.round(item.distanceKm * 10) / 10,
        photoKeys: Array.from(new Set(item.photoKeys)),
        customNotes: note?.notes ?? "",
        noteUpdatedAt: note ? note.updatedAt.toISOString() : null,
        ticketNo: ticketNoForCity(item.cityName),
      };
    })
    .sort((a, b) => b.lastVisitDate.localeCompare(a.lastVisitDate));
}
