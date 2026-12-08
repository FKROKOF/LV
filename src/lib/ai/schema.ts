import { AiError } from "@/lib/ai/errors";
import {
  MAX_TIME_BLOCKS_PER_DAY,
  MIN_TIME_BLOCKS_PER_DAY,
  PLACE_CATEGORIES,
  TRIP_DAY_MAX,
  TRIP_DAY_MIN,
  type PlaceCategory,
} from "@/config/trip-rules";

export type { PlaceCategory };

export type TimeBlock = {
  time: string;
  activity: string;
  placeName: string;
  placeCategory: PlaceCategory;
  transportHint: string;
  notes: string;
  /** 用户手动补充的地点；AI 生成的时间块没有该字段 */
  manual?: boolean;
};

export type DayPlan = {
  dayIndex: number;
  theme: string;
  timeBlocks: TimeBlock[];
};

export type VariantLabel = "A" | "B" | "C";

export type TripVariant = {
  variantLabel: VariantLabel;
  summary: string;
  days: DayPlan[];
};

/** 传给 OpenAI 兼容 API 的严格 JSON Schema（strict 模式要求所有属性必填、禁止额外字段） */
export const TRIP_PLAN_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["variants"],
  properties: {
    variants: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["variantLabel", "summary", "days"],
        properties: {
          variantLabel: { type: "string", enum: ["A", "B", "C"] },
          summary: { type: "string" },
          days: {
            type: "array",
            minItems: TRIP_DAY_MIN,
            maxItems: TRIP_DAY_MAX,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["dayIndex", "theme", "timeBlocks"],
              properties: {
                dayIndex: {
                  type: "integer",
                  minimum: TRIP_DAY_MIN,
                  maximum: TRIP_DAY_MAX,
                },
                theme: { type: "string" },
                timeBlocks: {
                  type: "array",
                  minItems: MIN_TIME_BLOCKS_PER_DAY,
                  maxItems: MAX_TIME_BLOCKS_PER_DAY,
                  items: {
                    type: "object",
                    additionalProperties: false,
                    required: [
                      "time",
                      "activity",
                      "placeName",
                      "placeCategory",
                      "transportHint",
                      "notes",
                    ],
                    properties: {
                      time: { type: "string" },
                      activity: { type: "string" },
                      placeName: { type: "string" },
                      placeCategory: {
                        type: "string",
                        enum: PLACE_CATEGORIES,
                      },
                      transportHint: { type: "string" },
                      notes: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

/** 单方案版 Schema：只要求 1 个方案对象，variantLabel 锁定为指定值 */
export function buildVariantJsonSchema(label: VariantLabel) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["variantLabel", "summary", "days"],
    properties: {
      variantLabel: { type: "string", enum: [label] },
      summary: { type: "string" },
      days: TRIP_PLAN_JSON_SCHEMA.properties.variants.items.properties.days,
    },
  };
}

const VARIANT_LABELS: VariantLabel[] = ["A", "B", "C"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function extractJsonBlock(content: string): string {
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();

  const objectStart = cleaned.indexOf("{");
  const arrayStart = cleaned.indexOf("[");
  const starts = [objectStart, arrayStart].filter((index) => index >= 0);
  if (starts.length === 0) return cleaned;

  const start = Math.min(...starts);
  const isObject = start === objectStart;
  const end = isObject ? cleaned.lastIndexOf("}") : cleaned.lastIndexOf("]");
  return end > start ? cleaned.slice(start, end + 1) : cleaned;
}

function normalizeTimeBlock(raw: unknown): TimeBlock | null {
  if (!isRecord(raw)) return null;

  const activity = readString(raw.activity);
  const placeName = readString(raw.placeName);
  if (!activity && !placeName) return null;

  const rawCategory = readString(raw.placeCategory);
  const placeCategory = PLACE_CATEGORIES.includes(rawCategory as PlaceCategory)
    ? (rawCategory as PlaceCategory)
    : "attraction";

  return {
    time: readString(raw.time, "--:--"),
    activity: activity || placeName,
    placeName: placeName || activity,
    placeCategory,
    transportHint: readString(raw.transportHint, "步行/公共交通"),
    notes: readString(raw.notes),
  };
}

function normalizeDay(raw: unknown, index: number): DayPlan {
  if (!isRecord(raw)) {
    throw new AiError(`第 ${index + 1} 天结构不正确`, "format");
  }

  const blocks = Array.isArray(raw.timeBlocks)
    ? raw.timeBlocks
        .map(normalizeTimeBlock)
        .filter((block): block is TimeBlock => block !== null)
    : [];

  if (blocks.length < MIN_TIME_BLOCKS_PER_DAY) {
    throw new AiError(
      `第 ${index + 1} 天的时间安排不足 ${MIN_TIME_BLOCKS_PER_DAY} 条`,
      "format",
    );
  }

  const hasMeal = blocks.some(
    (block) =>
      block.placeCategory === "food" ||
      /早餐|午餐|晚餐|小吃|餐厅/.test(block.activity),
  );
  if (!hasMeal) {
    throw new AiError(`第 ${index + 1} 天缺少餐饮安排`, "format");
  }

  return {
    dayIndex: index + 1,
    theme: readString(raw.theme, `第 ${index + 1} 天`),
    timeBlocks: blocks,
  };
}

function normalizeVariant(
  raw: unknown,
  label: VariantLabel,
  expectedDays: number,
): TripVariant {
  if (!isRecord(raw)) {
    throw new AiError(`方案 ${label} 结构不正确`, "format");
  }

  const summary = readString(raw.summary);
  if (summary.length < 8) {
    throw new AiError(`方案 ${label} 缺少方案说明`, "format");
  }

  const rawDays = Array.isArray(raw.days) ? raw.days : [];
  if (rawDays.length !== expectedDays) {
    throw new AiError(
      `方案 ${label} 返回 ${rawDays.length} 天，与请求的 ${expectedDays} 天不一致`,
      "format",
    );
  }

  return {
    variantLabel: label,
    summary,
    days: rawDays.map((day, dayIndex) => normalizeDay(day, dayIndex)),
  };
}

/** 解析并校验模型返回内容，任何结构异常都抛 AiError(format) */
export function parseTripPlanContent(
  content: string,
  expectedDays: number,
): TripVariant[] {
  const jsonText = extractJsonBlock(content);

  let payload: unknown;
  try {
    payload = JSON.parse(jsonText);
  } catch {
    throw new AiError("AI 返回的内容不是合法 JSON", "format");
  }

  const list = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.variants)
      ? payload.variants
      : null;

  if (!list || list.length < 3) {
    throw new AiError("AI 未返回 3 个方案", "format");
  }

  return list
    .slice(0, 3)
    .map((variant, index) =>
      normalizeVariant(variant, VARIANT_LABELS[index], expectedDays),
    );
}

/**
 * 解析「单方案」返回内容。
 * 兼容三种形态：裸方案对象、{ variants: [方案] }、[方案]。
 */
export function parseTripVariantContent(
  content: string,
  expectedDays: number,
  label: VariantLabel,
): TripVariant {
  const jsonText = extractJsonBlock(content);

  let payload: unknown;
  try {
    payload = JSON.parse(jsonText);
  } catch {
    throw new AiError("AI 返回的内容不是合法 JSON", "format");
  }

  const candidate = Array.isArray(payload)
    ? payload[0]
    : isRecord(payload) && Array.isArray(payload.variants)
      ? payload.variants[0]
      : payload;

  if (!candidate) {
    throw new AiError(`AI 未返回方案 ${label} 的内容`, "format");
  }

  return normalizeVariant(candidate, label, expectedDays);
}
