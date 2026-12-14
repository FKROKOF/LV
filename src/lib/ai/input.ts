import {
  BUDGET_OPTIONS,
  HOTEL_NEED_OPTIONS,
  TIME_SLOT_OPTIONS,
  TRANSPORT_PREFERENCE_OPTIONS,
  TRAVEL_KEYWORDS,
  TRAVEL_PACE_OPTIONS,
  TRAVEL_PREFERENCES,
  type BudgetValue,
  type HotelNeed,
  type TransportPreference,
  type TravelPace,
} from "@/lib/constants";
import type { GenerateInput } from "@/lib/ai/prompt";
import { convergeRegionName, resolveDestinationRegion } from "@/lib/region";
import { TRIP_DAY_MAX, TRIP_DAY_MIN } from "@/config/trip-rules";

export type ParseInputResult =
  | { ok: true; value: GenerateInput }
  | { ok: false; error: string };

const MAX_DESTINATIONS = 5;
const BUDGET_RANGE = { min: 1000, max: 50000 };
const DEFAULT_BUDGET_AMOUNT: Record<BudgetValue, number> = {
  economy: 3000,
  comfort: 8000,
  luxury: 20000,
};

function readDate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function parseGenerateInput(body: unknown): ParseInputResult {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "请求体格式不正确" };
  }

  const raw = body as Record<string, unknown>;

  // 地名联想框可能带 POI 后缀（「北京市人民政府(旧址)」「杭州东站」），
  // 先收敛成行政区名再校验长度：清洗后一般更短，不该因为 POI 太长被拒。
  const destination = convergeRegionName(
    typeof raw.destination === "string" ? raw.destination : "",
  );
  if (!destination) return { ok: false, error: "请填写目的地" };
  if (destination.length > 30) {
    return { ok: false, error: "目的地名称不能超过 30 个字符" };
  }

  const rawDestinations = Array.isArray(raw.destinations)
    ? raw.destinations.filter((item): item is string => typeof item === "string")
    : [];
  const destinations = Array.from(
    new Set(
      rawDestinations
        .map((item) => convergeRegionName(item))
        .filter((item) => item.length > 0 && item.length <= 30),
    ),
  ).slice(0, MAX_DESTINATIONS);
  if (destinations.length === 0) destinations.push(destination);

  const origin = convergeRegionName(
    typeof raw.origin === "string" ? raw.origin : "",
  ).slice(0, 30);

  /**
   * 目的地城市提示：在联想框里选中门店 / 景区时，高德会带回「天津市」这种城市名，
   * 前端按「目的地原名 → 城市」提交上来。名字本身能解析成省份的（「杭州」）优先用名字，
   * 只有「LO新世界百货店(东马路店)」这类 POI 才需要这份提示。
   */
  const cityHints = new Map<string, string>();
  const rawCityHints = raw.destinationCities;
  if (
    rawCityHints &&
    typeof rawCityHints === "object" &&
    !Array.isArray(rawCityHints)
  ) {
    for (const [key, value] of Object.entries(
      rawCityHints as Record<string, unknown>,
    )) {
      if (typeof value !== "string") continue;
      const name = key.trim();
      const city = value.trim();
      if (!name || !city || name.length > 60 || city.length > 30) continue;
      // 同时按原名与收敛后的行政区名登记，避免「北京市人民政府(旧址)」这类写法对不上
      cityHints.set(name, city);
      const converged = convergeRegionName(name);
      if (converged) cityHints.set(converged, city);
    }
  }

  const destRegions = destinations.flatMap((name) => {
    const region =
      resolveDestinationRegion(name) ??
      resolveDestinationRegion(cityHints.get(name) ?? "");
    return region ? [{ name, province: region.province, city: region.city }] : [];
  });

  const days = Number(raw.days);
  if (
    !Number.isInteger(days) ||
    days < TRIP_DAY_MIN ||
    days > TRIP_DAY_MAX
  ) {
    return {
      ok: false,
      error: `行程天数需在 ${TRIP_DAY_MIN}-${TRIP_DAY_MAX} 天之间`,
    };
  }

  if (!BUDGET_OPTIONS.some((option) => option.value === raw.budget)) {
    return { ok: false, error: "预算档位不正确" };
  }
  const budget = raw.budget as BudgetValue;

  const rawAmount = Number(raw.budgetAmount);
  const budgetAmount =
    Number.isFinite(rawAmount) &&
    rawAmount >= BUDGET_RANGE.min &&
    rawAmount <= BUDGET_RANGE.max
      ? Math.round(rawAmount)
      : DEFAULT_BUDGET_AMOUNT[budget];

  const startDate = readDate(raw.startDate);
  const endDate = readDate(raw.endDate);
  if (startDate === null || endDate === null) {
    return { ok: false, error: "出行日期格式不正确" };
  }
  if (startDate && endDate && new Date(endDate) < new Date(startDate)) {
    return { ok: false, error: "结束日期不能早于出发日期" };
  }

  const adults = Number(raw.adults ?? 1);
  const children = Number(raw.children ?? 0);
  if (!Number.isInteger(adults) || adults < 1 || adults > 9) {
    return { ok: false, error: "成人数量需在 1-9 之间" };
  }
  if (!Number.isInteger(children) || children < 0 || children > 9) {
    return { ok: false, error: "儿童数量需在 0-9 之间" };
  }

  const rawPreferences = Array.isArray(raw.preferences)
    ? raw.preferences.filter((item): item is string => typeof item === "string")
    : [];
  const preferences = Array.from(
    new Set(
      rawPreferences.filter((item) =>
        (TRAVEL_PREFERENCES as readonly string[]).includes(item),
      ),
    ),
  );

  const customRequirements =
    typeof raw.customRequirements === "string"
      ? raw.customRequirements.trim().slice(0, 200)
      : "";

  const arrivalTimeSlot =
    typeof raw.arrivalTimeSlot === "string" &&
    (TIME_SLOT_OPTIONS as readonly string[]).includes(raw.arrivalTimeSlot)
      ? raw.arrivalTimeSlot
      : undefined;
  const departureTimeSlot =
    typeof raw.departureTimeSlot === "string" &&
    (TIME_SLOT_OPTIONS as readonly string[]).includes(raw.departureTimeSlot)
      ? raw.departureTimeSlot
      : undefined;

  const readExactTime = (value: unknown) =>
    typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
      ? value
      : undefined;

  const arrivalExactTime = readExactTime(raw.arrivalExactTime);
  const departureExactTime = readExactTime(raw.departureExactTime);

  const hotelNeed: HotelNeed = HOTEL_NEED_OPTIONS.some(
    (option) => option.value === raw.hotelNeed,
  )
    ? (raw.hotelNeed as HotelNeed)
    : "need_recommend";
  const hotelDetails =
    typeof raw.hotelDetails === "string"
      ? raw.hotelDetails.trim().slice(0, 60)
      : undefined;
  const hotelAddress =
    typeof raw.hotelAddress === "string"
      ? raw.hotelAddress.trim().slice(0, 120)
      : undefined;
  const readCoordinate = (value: unknown, limit: number) =>
    typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit
      ? value
      : undefined;
  const hotelLat = readCoordinate(raw.hotelLat, 90);
  const hotelLng = readCoordinate(raw.hotelLng, 180);
  const hasHotelCoordinate = hotelLat !== undefined && hotelLng !== undefined;

  const rawKeywords = Array.isArray(raw.travelKeywords)
    ? raw.travelKeywords.filter(
        (item): item is string => typeof item === "string",
      )
    : [];
  const travelKeywords = Array.from(
    new Set(rawKeywords.filter((item) => TRAVEL_KEYWORDS.includes(item))),
  ).slice(0, 12);

  const travelPace: TravelPace = TRAVEL_PACE_OPTIONS.some(
    (option) => option.value === raw.travelPace,
  )
    ? (raw.travelPace as TravelPace)
    : "moderate";

  const transportPreference: TransportPreference =
    TRANSPORT_PREFERENCE_OPTIONS.some(
      (option) => option.value === raw.transportPreference,
    )
      ? (raw.transportPreference as TransportPreference)
      : "ai_recommend";

  let durationDays = days;
  let durationNights = Math.max(0, days - 1);
  if (startDate && endDate) {
    const span =
      Math.floor(
        (new Date(endDate).getTime() - new Date(startDate).getTime()) /
          86_400_000,
      ) + 1;
    if (span >= 1 && span <= 30) {
      durationDays = span;
      durationNights = Math.max(0, span - 1);
    }
  }

  return {
    ok: true,
    value: {
      origin: origin || undefined,
      destination,
      destinations,
      destRegions,
      days,
      budget,
      budgetAmount,
      startDate,
      endDate,
      adults,
      children,
      preferences,
      customRequirements: customRequirements || undefined,
      durationDays,
      durationNights,
      arrivalTimeSlot,
      departureTimeSlot,
      arrivalExactTime,
      departureExactTime,
      hotelNeed,
      hotelDetails: hotelDetails || undefined,
      hotelAddress: hotelAddress || undefined,
      hotelLat: hasHotelCoordinate ? hotelLat : undefined,
      hotelLng: hasHotelCoordinate ? hotelLng : undefined,
      travelKeywords,
      travelPace,
      transportPreference,
    },
  };
}
