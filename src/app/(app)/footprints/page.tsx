import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { History } from "lucide-react";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDate, toDateKey } from "@/lib/format";
import { isTripFinished } from "@/lib/constants";
import { loadTicketViews } from "@/lib/tickets-data";
import { cityHash } from "@/lib/tickets";
import { isSameRegion, resolveDestinationRegion } from "@/lib/region";
import { Button } from "@/components/ui/button";
import { FootprintsMoments } from "@/components/footprints/footprints-moments";
import { PageBackdrop } from "@/components/layout/page-backdrop";
import type {
  FootprintPlace,
  FootprintRoute,
} from "@/components/footprints/types";
import type {
  PassportCity,
  PassportProfile,
} from "@/components/tickets/types";

function tally(values: string[]) {
  const map = new Map<string, number>();
  values.forEach((value) => map.set(value, (map.get(value) ?? 0) + 1));
  return Array.from(map, ([label, count]) => ({ label, count })).sort(
    (a, b) => b.count - a.count,
  );
}

function geoKey(lat: number, lng: number) {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

function parsePhotos(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

/** 行程可填写多个目的地，存的是 JSON 数组字符串 */
function parseDestinationList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * 市级名称归一：高德返回「成都市」，行程目的地可能是「成都」，
 * 不去后缀会在同一个省里出现两条重复城市。
 */
function cityKey(name: string) {
  const trimmed = name.trim();
  return (
    trimmed.replace(
      /(特别行政区|自治区|自治州|自治县|地区|盟|市|区|县)$/,
      "",
    ) || trimmed
  );
}

/** 按省归并市级计数，同一城市的不同写法合并到短名下 */
function addCityCount(
  map: Map<string, Map<string, number>>,
  province: string,
  city: string,
) {
  let cityMap = map.get(province);
  if (!cityMap) {
    cityMap = new Map();
    map.set(province, cityMap);
  }
  const key = cityKey(city);
  cityMap.set(key, (cityMap.get(key) ?? 0) + 1);
}

/** 打卡照片有两个来源：CheckIn.photos（直接写入）与 PhotoMeta（相册导入 / 本机拍摄） */
function checkInPhotoKeys(
  item: { id: string; photos: string },
  photoKeysByCheckIn: Map<string, string[]>,
) {
  return Array.from(
    new Set([...(photoKeysByCheckIn.get(item.id) ?? []), ...parsePhotos(item.photos)]),
  );
}

export default async function FootprintsPage({
  searchParams,
}: {
  searchParams: { view?: string | string[]; city?: string | string[] };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const [checkIns, photos, trips] = await Promise.all([
    prisma.checkIn.findMany({
      where: { userId: session.user.id },
      orderBy: { visitDate: "asc" },
      select: {
        id: true,
        tripId: true,
        placeName: true,
        province: true,
        city: true,
        country: true,
        lat: true,
        lng: true,
        notes: true,
        visitDate: true,
        photos: true,
        trip: { select: { title: true, destination: true, transportMode: true } },
      },
    }),
    prisma.photoMeta.findMany({
      where: { trip: { userId: session.user.id } },
      orderBy: { takenAt: "asc" },
      select: {
        id: true,
        tripId: true,
        checkInId: true,
        localDbKey: true,
        lat: true,
        lng: true,
        takenAt: true,
        locationName: true,
        trip: { select: { title: true, transportMode: true } },
      },
    }),
    prisma.trip.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        title: true,
        destination: true,
        destinations: true,
        origin: true,
        startDate: true,
        createdAt: true,
        distance: true,
        transportMode: true,
        status: true,
        endDate: true,
      },
    }),
  ]);

  type PlaceAccumulator = FootprintPlace & { timestamp: number };
  const placeMap = new Map<string, PlaceAccumulator>();
  const photoKeysByCheckIn = new Map<string, string[]>();
  for (const photo of photos) {
    if (!photo.checkInId) continue;
    const keys = photoKeysByCheckIn.get(photo.checkInId) ?? [];
    keys.push(photo.localDbKey);
    photoKeysByCheckIn.set(photo.checkInId, keys);
  }

  for (const item of checkIns) {
    if (item.lat === null || item.lng === null) continue;

    const key = geoKey(item.lat, item.lng);
    const timestamp = new Date(item.visitDate).getTime();
    const photoKeys = checkInPhotoKeys(item, photoKeysByCheckIn);
    const existing = placeMap.get(key);

    if (existing) {
      if (item.notes.trim()) existing.notes.push(item.notes);
      existing.photoKeys = Array.from(
        new Set([...existing.photoKeys, ...photoKeys]),
      );
      existing.photoCount = existing.photoKeys.length;
      existing.timestamp = Math.min(existing.timestamp, timestamp);
      continue;
    }

    placeMap.set(key, {
      id: key,
      name: item.placeName,
      lat: item.lat,
      lng: item.lng,
      city: item.city?.trim() || item.trip.destination,
      tripId: item.tripId,
      tripTitle: item.trip.title,
      transportMode: item.trip.transportMode,
      dateLabel: formatDate(item.visitDate),
      notes: item.notes.trim() ? [item.notes] : [],
      photoKeys,
      photoCount: photoKeys.length,
      timestamp,
    });
  }

  for (const photo of photos) {
    // 打卡照片已按 checkInId 归入对应地点；这里只处理相册导入的独立照片
    if (photo.checkInId || photo.lat === null || photo.lng === null) continue;
    const key = geoKey(photo.lat, photo.lng);
    const timestamp = new Date(photo.takenAt).getTime();
    const existing = placeMap.get(key);

    if (existing) {
      existing.photoKeys = Array.from(
        new Set([...existing.photoKeys, photo.localDbKey]),
      );
      existing.photoCount = existing.photoKeys.length;
      continue;
    }

    placeMap.set(key, {
      id: key,
      name: photo.locationName || "照片打卡",
      lat: photo.lat,
      lng: photo.lng,
      tripId: photo.tripId,
      tripTitle: photo.trip.title,
      transportMode: photo.trip.transportMode,
      dateLabel: formatDate(photo.takenAt),
      notes: [],
      photoKeys: [photo.localDbKey],
      photoCount: 1,
      timestamp,
    });
  }

  const places: FootprintPlace[] = Array.from(placeMap.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .map((place) => ({
      id: place.id,
      name: place.name,
      lat: place.lat,
      lng: place.lng,
      city: place.city,
      tripId: place.tripId,
      tripTitle: place.tripTitle,
      transportMode: place.transportMode,
      dateLabel: place.dateLabel,
      notes: place.notes,
      photoKeys: place.photoKeys,
      photoCount: place.photoCount,
    }));

  const routeMap = new Map<
    string,
    {
      tripId: string;
      transportMode: string;
      points: { lng: number; lat: number; date: number }[];
    }
  >();
  for (const item of checkIns) {
    if (item.lat === null || item.lng === null) continue;

    const route = routeMap.get(item.tripId) ?? {
      tripId: item.tripId,
      transportMode: item.trip.transportMode,
      points: [],
    };
    route.points.push({
      lng: item.lng,
      lat: item.lat,
      date: new Date(item.visitDate).getTime(),
    });
    routeMap.set(item.tripId, route);
  }

  const routes: FootprintRoute[] = Array.from(routeMap.values())
    .filter((route) => route.points.length >= 2)
    .map((route) => ({
      tripId: route.tripId,
      transportMode: route.transportMode,
      path: route.points
        .sort((a, b) => a.date - b.date)
        .map((point) => [point.lng, point.lat] as [number, number]),
    }));

  const activeTripIds = new Set(places.map((place) => place.tripId));
  const totalDistance = trips
    .filter((trip) => activeTripIds.has(trip.id))
    .reduce((sum, trip) => sum + trip.distance, 0);

  /**
   * 行程是否「旅行结束」：
   * - 用户手动点了「完成行程」，或
   * - 行程结束日期已过（结束当天仍算旅途中，没删计划就自动算去过）
   * 未结束的行程只算「出发中」，不会把地图点成已去过。
   */
  const tripStatusById = new Map(trips.map((trip) => [trip.id, trip]));

  /** 行程没结束前，行程里的打卡也只是「出发中」，结束后才变成回忆 */
  const finishedCheckIns = checkIns.filter((item) => {
    const trip = tripStatusById.get(item.tripId);
    return trip ? isTripFinished(trip.status, trip.endDate) : false;
  });

  // 按省份聚合市级打卡明细（传递给 ECharts 点亮地图做市级下钻用）
  const cityTallyByProvince = new Map<string, Map<string, number>>();
  for (const item of finishedCheckIns) {
    const prov = item.province?.trim();
    const city = item.city?.trim();
    if (!prov || !city) continue;
    addCityCount(cityTallyByProvince, prov, city);
  }
  /** 打卡聚合出的省份统计（未标注省份的打卡单独计数，不参与地图点亮） */
  const provinces = tally(finishedCheckIns.map((item) => item.province || "未标注省份"));

  /**
   * 行程分三档参与地图：
   * - 已结束（completed / 结束日期已过）→ 计入「已去过」，和打卡同色
   * - selected 且还没结束 → 计入「出发中」，地图上用绿色单独标注
   * - 其他（生成中 / 待选择）与已删除 → 不点亮
   */
  const visitedTrips = trips.filter((trip) =>
    isTripFinished(trip.status, trip.endDate),
  );
  const plannedTrips = trips.filter(
    (trip) =>
      trip.status === "selected" &&
      !isTripFinished(trip.status, trip.endDate),
  );

  const provinceCount = new Map<string, number>(
    provinces.map((item) => [item.label, item.count] as [string, number]),
  );

  /** 把一批行程的目的地并入指定统计表（复用于「已去过」和「出发中」） */
  function mergeTripRegions(
    list: typeof trips,
    provinceTarget: Map<string, number>,
    cityTarget: Map<string, Map<string, number>>,
  ) {
    for (const trip of list) {
      const candidates = [
        trip.destination,
        ...parseDestinationList(trip.destinations),
      ];
      for (const candidate of candidates) {
        const region = resolveDestinationRegion(candidate);
        if (!region) continue;
        if (!provinceTarget.has(region.province)) {
          provinceTarget.set(region.province, 1);
        }
        // 目的地只写到省一级（「西藏自治区」）时 city 为空，跳过市级统计
        if (!region.city) continue;
        let cityMap = cityTarget.get(region.province);
        if (!cityMap) {
          cityMap = new Map();
          cityTarget.set(region.province, cityMap);
        }
        const key = cityKey(region.city);
        if (!cityMap.has(key)) cityMap.set(key, 1);
      }
    }
  }

  // 已完成行程并入「已去过」
  mergeTripRegions(visitedTrips, provinceCount, cityTallyByProvince);

  // 计划中的行程单独统计
  const plannedProvinceCount = new Map<string, number>();
  const plannedCityByProvince = new Map<string, Map<string, number>>();
  mergeTripRegions(plannedTrips, plannedProvinceCount, plannedCityByProvince);

  const provinceList = Array.from(provinceCount, ([label, count]) => ({
    label,
    count,
  })).sort((a, b) => b.count - a.count);

  const provincesWithCities = provinceList.map((p) => {
    const cityMap = cityTallyByProvince.get(p.label);
    const cities = cityMap
      ? Array.from(cityMap, ([name, count]) => ({ name, count })).sort(
          (a, b) => b.count - a.count,
        )
      : [];
    return { name: p.label, count: p.count, cities };
  });

  /** 出发中的省份（已经去过的省份不再重复算作「出发中」） */
  const plannedRegions = Array.from(plannedProvinceCount, ([label, count]) => {
    const cityMap = plannedCityByProvince.get(label);
    const cities = cityMap
      ? Array.from(cityMap, ([name, cityCount]) => ({
          name,
          count: cityCount,
        })).sort((a, b) => b.count - a.count)
      : [];
    return { name: label, count, cities };
  }).filter(
    (item) => !provinceList.some((visited) => isSameRegion(visited.label, item.name)),
  );

  const countries = tally(checkIns.map((item) => item.country || "中国"));
  const years = tally(
    checkIns.map((item) => String(new Date(item.visitDate).getFullYear())),
  ).sort((a, b) => Number(b.label) - Number(a.label));

  const latestVisit = checkIns[checkIns.length - 1]?.visitDate;
  const tickets = await loadTicketViews(session.user.id);

  // 护照证件栏与印章：以行程创建时填写的目的地 / 出发地 / 日期为准
  const account = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { nickname: true, avatarStyle: true, createdAt: true },
  });
  // 复用上面已经查过的行程（含 destination / origin / startDate）
  const tripRows = trips;

  const stripCitySuffix = (value: string) =>
    value.trim().replace(/(特别行政区|自治区|省|市)$/, "");

  const ticketByCity = new Map<string, (typeof tickets)[number]>();
  tickets.forEach((ticket) => {
    const key = stripCitySuffix(ticket.cityName);
    if (key && !ticketByCity.has(key)) ticketByCity.set(key, ticket);
  });

  const passportCityMap = new Map<string, PassportCity>();
  // 护照只盖「已结束」的行程：计划中的目的地还没去，不能提前盖章
  visitedTrips.forEach((trip) => {
    const key = stripCitySuffix(trip.destination ?? "");
    if (!key) return;

    const date = toDateKey(trip.startDate ?? trip.createdAt);
    const ticket = ticketByCity.get(key);
    const existing = passportCityMap.get(key);

    if (existing) {
      if (date < existing.date) existing.date = date;
      existing.ticketId ??= ticket?.id;
      existing.tripId ??= trip.id;
      return;
    }

    passportCityMap.set(key, {
      city: ticket?.cityName || key,
      date,
      ticketId: ticket?.id,
      tripId: trip.id,
    });
  });

  // 只有打卡、没有对应行程的城市也补进护照（未结束行程里的打卡同样先不盖章）
  const finishedCityKeys = new Set(
    finishedCheckIns
      .map((item) => stripCitySuffix(item.city ?? ""))
      .filter(Boolean),
  );
  tickets.forEach((ticket) => {
    const key = stripCitySuffix(ticket.cityName);
    if (!key || passportCityMap.has(key)) return;
    if (!finishedCityKeys.has(key)) return;
    passportCityMap.set(key, {
      city: ticket.cityName,
      date: ticket.firstVisitDate.slice(0, 10),
      ticketId: ticket.id,
    });
  });

  const passportCities: PassportCity[] = Array.from(
    passportCityMap.values(),
  ).sort((a, b) => a.date.localeCompare(b.date));

  const tripTimestamps = visitedTrips.map((trip) =>
    (trip.startDate ?? trip.createdAt).getTime(),
  );
  const issuedAt = new Date(
    tripTimestamps.length > 0
      ? Math.min(...tripTimestamps)
      : (account?.createdAt ?? new Date()),
  );
  const expiresAt = new Date(issuedAt);
  expiresAt.setFullYear(expiresAt.getFullYear() + 10);

  const originTally = new Map<string, number>();
  tripRows.forEach((trip) => {
    const origin = trip.origin?.trim();
    if (!origin) return;
    originTally.set(origin, (originTally.get(origin) ?? 0) + 1);
  });
  const hometown =
    Array.from(originTally.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    "—";

  const pad = (value: number) => String(value).padStart(2, "0");
  const formatPassportDate = (value: Date) =>
    `${value.getFullYear()}/${pad(value.getMonth() + 1)}/${pad(
      value.getDate(),
    )}`;

  const passport: PassportProfile = {
    name: account?.nickname?.trim() || "TRAVELER",
    passportNo: `BOVUE-${issuedAt.getFullYear()}-${String(
      (cityHash(session.user.id) % 90) + 10,
    )}`,
    issueDate: formatPassportDate(issuedAt),
    validUntil: formatPassportDate(expiresAt),
    hometown,
    totalTrips: visitedTrips.length,
    avatarStyle: account?.avatarStyle ?? "sunset",
  };

  // 照片墙：一条打卡一张卡片，无照片的记录用纯心得样式展示，按打卡时间倒序
  const gallery = [...checkIns]
    .sort((a, b) => new Date(b.visitDate).getTime() - new Date(a.visitDate).getTime())
    .map((item) => ({
      id: item.id,
      placeName: item.placeName,
      city: item.city?.trim() ?? "",
      date: item.visitDate.toISOString(),
      notes: item.notes?.trim() ?? "",
      photos: checkInPhotoKeys(item, photoKeysByCheckIn),
    }))
    // 既没有照片也没有心得，没有可展示的回忆内容，不进入照片墙
    .filter((item) => item.photos.length > 0 || item.notes.length > 0);

  const viewParam = Array.isArray(searchParams.view)
    ? searchParams.view[0]
    : searchParams.view;
  const view =
    viewParam === "tickets"
      ? "tickets"
      : viewParam === "gallery"
        ? "gallery"
        : "map";
  const city = Array.isArray(searchParams.city)
    ? searchParams.city[0]
    : searchParams.city;

  // 照片总数 = 打卡照片（CheckIn.photos 与 PhotoMeta 合并去重）+ 未挂靠打卡的相册导入照片
  const photoTotal =
    checkIns.reduce(
      (sum, item) => sum + checkInPhotoKeys(item, photoKeysByCheckIn).length,
      0,
    ) + photos.filter((photo) => !photo.checkInId).length;

  return (
    <div className="relative isolate mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageBackdrop variant="routes" />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Moments</p>
          <h1 className="page-title mt-1.5">拾光</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            把去过的远方，一点点点亮在地图上
          </p>
        </div>
        {latestVisit ? (
          <p className="text-xs text-muted-foreground/80">
            最近打卡 · {formatDate(latestVisit)}
          </p>
        ) : null}
        <Button asChild variant="outline" size="sm" className="h-9 bg-card/80">
          <Link href="/footprints/timeline">
            <History className="h-4 w-4" />
            时间轴
          </Link>
        </Button>
      </div>

      <FootprintsMoments
        initialView={view}
        city={city}
        places={places}
        routes={routes}
        stats={{
          stations: places.length,
          distance: totalDistance,
          photos: photoTotal,
        }}
        progress={{
          total: checkIns.length,
          provinces: provinceList,
          countries,
          years,
        }}
        /** 省份+市级打卡明细（用于 ECharts 市级下钻点亮） */
        visitedRegions={provincesWithCities}
        plannedRegions={plannedRegions}
        tickets={tickets}
        gallery={gallery}
        passport={passport}
        passportCities={passportCities}
      />
    </div>
  );
}
