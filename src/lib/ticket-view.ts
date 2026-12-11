import type { CityTicketSummary } from "@/lib/tickets";
import { toDateKey } from "@/lib/format";
import type { TicketView } from "@/components/tickets/types";
import {
  TICKET_COLORS,
  TICKET_TEMPLATES,
  getTicketPalette,
  getTicketTemplate,
  type TicketColorKey,
  type TicketTemplate,
} from "@/components/tickets/ticket-styles";

/** 常见城市拼音；未收录的城市回退为大写城市名 */
const CITY_PINYIN: Record<string, string> = {
  北京市: "BEI JING",
  上海市: "SHANG HAI",
  天津市: "TIAN JIN",
  重庆市: "CHONG QING",
  哈尔滨市: "HA ER BIN",
  长春市: "CHANG CHUN",
  沈阳市: "SHEN YANG",
  大连市: "DA LIAN",
  杭州市: "HANG ZHOU",
  宁波市: "NING BO",
  嘉兴市: "JIA XING",
  苏州市: "SU ZHOU",
  南京市: "NAN JING",
  无锡市: "WU XI",
  广州市: "GUANG ZHOU",
  深圳市: "SHEN ZHEN",
  珠海市: "ZHU HAI",
  厦门市: "XIA MEN",
  福州市: "FU ZHOU",
  成都市: "CHENG DU",
  大理市: "DA LI",
  昆明市: "KUN MING",
  丽江市: "LI JIANG",
  西安市: "XI AN",
  武汉市: "WU HAN",
  长沙市: "CHANG SHA",
  青岛市: "QING DAO",
  济南市: "JI NAN",
  郑州市: "ZHENG ZHOU",
  三亚市: "SAN YA",
  拉萨市: "LA SA",
  乌鲁木齐市: "WU LU MU QI",
};

const COVER_GRADIENTS = [
  "linear-gradient(150deg, #131e2b 0%, #33566c 42%, #b5794f 74%, #e9c99a 100%)",
  "linear-gradient(150deg, #172e28 0%, #4a7361 48%, #a9bfa1 78%, #e3e6cd 100%)",
  "linear-gradient(150deg, #241c13 0%, #5d4629 46%, #b98b4e 76%, #e8c88f 100%)",
  "linear-gradient(150deg, #1b2530 0%, #4c6b86 44%, #9fb3c1 70%, #efc39a 100%)",
  "linear-gradient(160deg, #0b1220 0%, #1c3149 45%, #3a5878 72%, #8fa4bd 100%)",
  "linear-gradient(150deg, #2a1f2f 0%, #5a4362 48%, #a98f9f 76%, #e3cdbc 100%)",
];

export type CityTicketStyleRecord = {
  id: string;
  cityName: string;
  notes: string;
  coverPhotoUrl: string | null;
  customPhotoCount: number | null;
  customDistance: number | null;
  customStartDate: Date | null;
  customEndDate: Date | null;
  templateStyle: string;
  themeColor: string;
};

export function cityPinyin(cityName: string) {
  const key = cityName.trim();
  const withoutSuffix = key.replace(/[市州盟区县]$/, "");
  const direct = CITY_PINYIN[key] ?? CITY_PINYIN[`${withoutSuffix}市`];
  return (direct ?? (withoutSuffix || key)).toUpperCase();
}

export function coverGradientForCity(cityName: string, hash: number) {
  return COVER_GRADIENTS[hash % COVER_GRADIENTS.length];
}

export function toDateInput(value: Date) {
  return toDateKey(value);
}

function resolveTemplate(value?: string | null): TicketTemplate {
  return TICKET_TEMPLATES.some((item) => item.id === value)
    ? (value as TicketTemplate)
    : "classic";
}

function resolveColor(value?: string | null): TicketColorKey {
  return TICKET_COLORS.some((item) => item.id === value)
    ? (value as TicketColorKey)
    : "default";
}

/**
 * 聚合结果 + 用户票根设置 → UI 展示模型。
 * custom* 字段只覆盖票面展示，真实统计仍保留在 summary 中。
 */
export function toTicketView(
  summary: CityTicketSummary,
  record: CityTicketStyleRecord | undefined,
  hash: number,
): TicketView {
  const start = record?.customStartDate
    ? toDateInput(record.customStartDate)
    : summary.firstVisitDate.slice(0, 10);
  const end = record?.customEndDate
    ? toDateInput(record.customEndDate)
    : summary.lastVisitDate.slice(0, 10);

  return {
    id: record?.id ?? summary.cityName,
    cityName: summary.cityName,
    cityPinyin: cityPinyin(summary.cityName),
    region: summary.region,
    country: summary.country,
    coverPhotoUrl: record?.coverPhotoUrl ?? "",
    coverGradient: coverGradientForCity(summary.cityName, hash),
    firstVisitDate: start,
    lastVisitDate: end,
    totalCheckIns: summary.totalCheckIns,
    totalPhotos: record?.customPhotoCount ?? summary.totalPhotos,
    distanceKm: record?.customDistance ?? summary.distanceKm,
    notes: record?.notes ?? summary.customNotes,
    ticketNo: summary.ticketNo,
    templateStyle: resolveTemplate(record?.templateStyle),
    themeColor: resolveColor(record?.themeColor),
  };
}

export function ticketThemeLabel(themeColor: string) {
  return getTicketPalette(themeColor).label;
}

export function ticketTemplateLabel(templateStyle: string) {
  return getTicketTemplate(templateStyle).label;
}
