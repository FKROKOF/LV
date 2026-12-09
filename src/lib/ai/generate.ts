import { AiError } from "@/lib/ai/errors";
import { buildMockVariants } from "@/lib/ai/mock";
import {
  VARIANT_STYLES,
  buildVariantSystemPrompt,
  buildUserPrompt,
  type DayRange,
  type GenerateInput,
  type VariantStyle,
} from "@/lib/ai/prompt";
import {
  buildVariantJsonSchema,
  parseTripVariantContent,
  type TripVariant,
} from "@/lib/ai/schema";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
/**
 * 单次请求上限。三套方案已拆成并发请求，每套只输出约三分之一内容，
 * 留 45 秒兜底：超时由本层抛出可读错误，避免撞上平台层
 * （Netlify 同步函数 60 秒上限）被直接掐断成不可解释的 502。
 */
const REQUEST_TIMEOUT_MS = 90_000;
/** 单套方案的最大输出；分段后每段 5 天左右，8192 足够 */
const MAX_OUTPUT_TOKENS = 8192;

/**
 * 分段生成阈值：超过该天数就把一套方案拆成多段并行生成。
 *
 * 线上实测：7 天单段约 35-40 秒、产出 39-47 个地点；10 天单段会同时
 * 撞上 45 秒请求超时和 8192 tokens 输出上限（finish_reason=length）。
 * 拆成 5 天一段后每段输出减半，两段并行，墙钟时间回到 25 秒以内。
 */
const CHUNK_DAYS = 5;
const SINGLE_CALL_MAX_DAYS = 6;

function buildDayChunks(days: number): DayRange[] {
  if (days <= SINGLE_CALL_MAX_DAYS) return [{ start: 1, end: days }];

  // 均分段数，避免出现「5 天 + 2 天」这类尾巴过短的切法
  const count = Math.ceil(days / CHUNK_DAYS);
  const size = Math.ceil(days / count);

  const chunks: DayRange[] = [];
  for (let start = 1; start <= days; start += size) {
    chunks.push({ start, end: Math.min(days, start + size - 1) });
  }
  return chunks;
}

export type GenerateResult = {
  variants: TripVariant[];
  source: "llm" | "mock";
  notice?: string;
  /** 模型输出格式异常时是否触发过自动重试 */
  retried?: boolean;
};

type LlmConfig = { apiKey: string; baseUrl: string; model: string };
type ResponseFormat = "json_schema" | "json_object" | "none";

function getLlmConfig(): LlmConfig | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  return {
    apiKey,
    baseUrl: (process.env.OPENAI_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(
      /\/+$/,
      "",
    ),
    model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
  };
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function callChatCompletions(
  config: LlmConfig,
  input: GenerateInput,
  style: VariantStyle,
  format: ResponseFormat,
  range?: DayRange,
): Promise<Response> {
  return fetch(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    body: JSON.stringify({
      model: config.model,
      temperature: 0.7,
      max_tokens: MAX_OUTPUT_TOKENS,
      messages: [
        { role: "system", content: buildVariantSystemPrompt(input, style, range) },
        { role: "user", content: buildUserPrompt(input, style, range) },
      ],
      ...(format === "none"
        ? {}
        : {
            response_format:
              format === "json_schema"
                ? {
                    type: "json_schema",
                    json_schema: {
                      name: `trip_plan_${style.label.toLowerCase()}`,
                      strict: true,
                      schema: buildVariantJsonSchema(style.label),
                    },
                  }
                : { type: "json_object" },
          }),
    }),
  });
}

function isAbortError(error: unknown) {
  if (typeof error !== "object" || error === null) return false;
  const name = (error as { name?: string }).name;
  return name === "TimeoutError" || name === "AbortError";
}

/** 网络层异常统一转成可读的 AiError，避免冒泡成 500 或平台级错误 */
async function requestCompletion(
  config: LlmConfig,
  input: GenerateInput,
  style: VariantStyle,
  format: ResponseFormat,
  range?: DayRange,
): Promise<Response> {
  try {
    return await callChatCompletions(config, input, style, format, range);
  } catch (error) {
    if (isAbortError(error)) {
      throw new AiError(
        `方案 ${style.label} 生成超时，请稍后重试或减少行程天数`,
        "upstream",
      );
    }
    console.error(`[ai/generate] 方案 ${style.label} 请求失败：`, error);
    throw new AiError(
      "AI 服务连接失败，请检查网络或 OPENAI_BASE_URL 配置",
      "upstream",
    );
  }
}

function isResponseFormatUnsupported(status: number, detail: string) {
  if (status !== 400 && status !== 422) return false;

  const normalized = detail.toLowerCase();
  const mentionsFormat =
    normalized.includes("response_format") ||
    normalized.includes("json_schema") ||
    normalized.includes("json_object") ||
    normalized.includes("json mode") ||
    normalized.includes("json 模式");
  const indicatesUnsupported =
    /not support|unsupported|unrecogni[sz]ed|unknown (?:field|parameter|argument)/.test(
      normalized,
    ) || /不支持|未知参数|无法识别/.test(detail);

  return mentionsFormat && indicatesUnsupported;
}

function completionHttpError(status: number, detail: string) {
  const guidance =
    status === 400 || status === 422
      ? "，请检查 OPENAI_MODEL 模型名称及请求参数"
      : "";
  return new AiError(
    `AI 服务调用失败（HTTP ${status}）${guidance}${detail ? `：${detail}` : ""}`,
    "upstream",
  );
}

async function readVariantContent(
  config: LlmConfig,
  input: GenerateInput,
  style: VariantStyle,
  range?: DayRange,
): Promise<string> {
  let response = await requestCompletion(config, input, style, "json_schema", range);

  // 仅在服务明确表示不支持 response_format 时降级；模型名等真实 400 立即失败
  for (const fallbackFormat of ["json_object", "none"] as const) {
    if (response.ok) break;
    const detail = (await response.text()).slice(0, 300);
    if (!isResponseFormatUnsupported(response.status, detail)) {
      throw completionHttpError(response.status, detail);
    }
    response = await requestCompletion(config, input, style, fallbackFormat, range);
  }

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw completionHttpError(response.status, detail);
  }

  const data = (await response.json().catch(() => null)) as {
    choices?: { message?: { content?: string }; finish_reason?: string }[];
  } | null;

  const choice = data?.choices?.[0];
  const content = choice?.message?.content;
  if (!content || !content.trim()) {
    throw new AiError(`方案 ${style.label} 返回内容为空`, "format");
  }

  // 输出被截断时 JSON 必然不完整，重试同样的请求仍会截断，直接快速失败
  if (choice?.finish_reason === "length") {
    throw new AiError(
      "行程内容较长，AI 输出超出长度限制被截断，请尝试减少行程天数后重试",
      "upstream",
    );
  }

  return content;
}

type VariantOutcome = { variant: TripVariant; retried: boolean };

/** 生成并解析一段（整段或其中一个天数区间），格式异常重试一次 */
async function generateSegment(
  config: LlmConfig,
  input: GenerateInput,
  style: VariantStyle,
  range: DayRange,
): Promise<{ variant: TripVariant; retried: boolean }> {
  const expectedDays = range.end - range.start + 1;
  const tag =
    range.start === 1 && range.end === input.days
      ? `方案 ${style.label}`
      : `方案 ${style.label} 第 ${range.start}-${range.end} 天`;

  const content = await readVariantContent(config, input, style, range);

  try {
    return {
      variant: parseTripVariantContent(content, expectedDays, style.label),
      retried: false,
    };
  } catch (error) {
    // 仅对格式异常重试一次；网络/鉴权等错误直接抛出
    if (!(error instanceof AiError) || error.code !== "format") throw error;

    console.error(
      `[ai/generate] ${tag} 首次解析失败，将重试一次：`,
      error.message,
      `内容尾部：${content.slice(-200)}`,
    );

    const retryContent = await readVariantContent(config, input, style, range);
    try {
      return {
        variant: parseTripVariantContent(
          retryContent,
          expectedDays,
          style.label,
        ),
        retried: true,
      };
    } catch (retryError) {
      if (retryError instanceof AiError && retryError.code === "format") {
        console.error(
          `[ai/generate] ${tag} 重试后仍解析失败：`,
          retryError.message,
          `内容尾部：${retryContent.slice(-200)}`,
        );
        throw new AiError(
          `${tag} 的行程格式异常，自动重试后仍无法解析，请稍后再试`,
          "format",
        );
      }
      throw retryError;
    }
  }
}

async function generateVariant(
  config: LlmConfig,
  input: GenerateInput,
  style: VariantStyle,
): Promise<VariantOutcome> {
  const startedAt = Date.now();
  const chunks = buildDayChunks(input.days);

  // 短行程一次生成；长行程按天区间并行分段，再按顺序拼接
  const outcomes = await Promise.all(
    chunks.map((range) => generateSegment(config, input, style, range)),
  );

  const days = outcomes
    .flatMap((outcome) => outcome.variant.days)
    .map((day, index) => ({ ...day, dayIndex: index + 1 }));

  if (days.length !== input.days) {
    throw new AiError(
      `方案 ${style.label} 返回 ${days.length} 天，与请求的 ${input.days} 天不一致`,
      "format",
    );
  }

  console.info(
    `[ai/generate] 方案 ${style.label} 完成，${chunks.length} 段，耗时 ${Date.now() - startedAt}ms`,
  );

  return {
    variant: {
      variantLabel: style.label,
      // 分段时只有第一段包含完整风格说明，取它作为整套方案的说明
      summary: outcomes[0].variant.summary,
      days,
    },
    retried: outcomes.some((outcome) => outcome.retried),
  };
}

export async function generateItineraries(
  input: GenerateInput,
): Promise<GenerateResult> {
  const config = getLlmConfig();

  if (!config) {
    await delay(600);
    return {
      variants: buildMockVariants(input),
      source: "mock",
      notice: "未配置 OPENAI_API_KEY，已自动使用 Mock 数据，配置后可切换为真实 AI",
    };
  }

  // 三套方案并发生成：每套输出量约为原先的三分之一，
  // 墙钟时间从「串行吐完三套」降为「最慢的一套」。
  const startedAt = Date.now();
  const settled = await Promise.allSettled(
    VARIANT_STYLES.map((style) => generateVariant(config, input, style)),
  );
  console.info(
    `[ai/generate] 三套方案并发结束，总耗时 ${Date.now() - startedAt}ms`,
  );

  const failure = settled.find(
    (item): item is PromiseRejectedResult => item.status === "rejected",
  );
  if (failure) throw failure.reason;

  const outcomes = settled.map(
    (item) => (item as PromiseFulfilledResult<VariantOutcome>).value,
  );
  const retried = outcomes.some((outcome) => outcome.retried);

  return {
    variants: outcomes.map((outcome) => outcome.variant),
    source: "llm",
    retried: retried || undefined,
  };
}
