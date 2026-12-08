import { prisma } from "@/lib/prisma";
import { buildCityTickets, cityHash } from "@/lib/tickets";
import { toTicketView } from "@/lib/ticket-view";
import type { TicketView } from "@/components/tickets/types";

export type CityTicketDetail = {
  ticket: TicketView;
  /** 系统聚合的真实值，用于编辑页「恢复默认」 */
  real: {
    photoCount: number;
    distanceKm: number;
    startDate: string;
    endDate: string;
  };
  /** 该城市打卡照片的 IndexedDB Key，可作为封面候选 */
  photoKeys: string[];
};

const CHECK_IN_SELECT = {
  city: true,
  province: true,
  country: true,
  lat: true,
  lng: true,
  visitDate: true,
  photos: true,
  photoMetadata: { select: { localDbKey: true } },
  trip: { select: { destination: true } },
} as const;

const CITY_TICKET_SELECT = {
  id: true,
  cityName: true,
  notes: true,
  coverPhotoUrl: true,
  customPhotoCount: true,
  customDistance: true,
  customStartDate: true,
  customEndDate: true,
  templateStyle: true,
  themeColor: true,
  updatedAt: true,
} as const;

async function loadRawData(userId: string) {
  const [checkIns, records] = await Promise.all([
    prisma.checkIn.findMany({
      where: { userId },
      orderBy: { visitDate: "asc" },
      select: CHECK_IN_SELECT,
    }),
    prisma.cityTicket.findMany({
      where: { userId },
      select: CITY_TICKET_SELECT,
    }),
  ]);

  return { checkIns, records };
}

/** 票根集列表：按城市聚合 CheckIn，并合并用户保存的票根样式 */
export async function loadTicketViews(userId: string): Promise<TicketView[]> {
  const { checkIns, records } = await loadRawData(userId);
  const summaries = buildCityTickets(
    checkIns,
    records.map((record) => ({
      cityName: record.cityName,
      notes: record.notes,
      updatedAt: record.updatedAt,
    })),
  );
  const recordMap = new Map(records.map((record) => [record.cityName, record]));

  return summaries.map((summary) =>
    toTicketView(summary, recordMap.get(summary.cityName), cityHash(summary.cityName)),
  );
}

/** 编辑页：单个城市的展示数据 + 真实统计 + 可选封面照片 */
export async function loadTicketDetail(
  userId: string,
  cityName: string,
): Promise<CityTicketDetail | null> {
  const { checkIns, records } = await loadRawData(userId);
  const summaries = buildCityTickets(
    checkIns,
    records.map((record) => ({
      cityName: record.cityName,
      notes: record.notes,
      updatedAt: record.updatedAt,
    })),
  );
  const summary = summaries.find((item) => item.cityName === cityName);
  if (!summary) return null;

  const record = records.find((item) => item.cityName === cityName);

  return {
    ticket: toTicketView(summary, record, cityHash(summary.cityName)),
    real: {
      photoCount: summary.totalPhotos,
      distanceKm: summary.distanceKm,
      startDate: summary.firstVisitDate.slice(0, 10),
      endDate: summary.lastVisitDate.slice(0, 10),
    },
    photoKeys: summary.photoKeys.slice(0, 12),
  };
}
