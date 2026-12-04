import { AiError } from "@/lib/ai/errors";
import { buildMockVariants } from "@/lib/ai/mock";
import {
  buildSystemPrompt,
  buildUserPrompt,
  type GenerateInput,
} from "@/lib/ai/prompt";
import {
  TRIP_PLAN_JSON_SCHEMA,
  parseTripPlanContent,
  type TripVariant,
} from "@/lib/ai/schema";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const REQUEST_TIMEOUT_MS = 300_000;
// DeepSeek-V3 单次最大输出 8192 tokens；3 套方案 × 3 天约需 4300 tokens，
// 低于此值会被截断成非法 JSON（finish_reason=length）
const MAX_OUTPUT_TOKENS = 8192;

export type GenerateResult = {
  variants: TripVariant[];
  source: "llm" | "mock";
  notice?: string;
  /** 模型输出格式异常时是否触发过自动重试 */
  retried?: boolean;
};

type LlmConfig = { apiKey: string; baseUrl: string; model: string };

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

async function callChatCompletions(
  config: LlmConfig,
  input: GenerateInput,
  format: "json_schema" | "json_object" | "none",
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
        { role: "system", content: buildSystemPrompt(input) },
        { role: "user", content: buildUserPrompt(input) },
      ],
      ...(format === "none"
        ? {}
        : {
            response_format:
              format === "json_schema"
                ? {
                    type: "json_schema",
                    json_schema: {
                      name: "trip_plans",
                      strict: true,
                      schema: TRIP_PLAN_JSON_SCHEMA,
                    },
                  }
                : { type: "json_object" },
          }),
    }),
  });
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

async function readCompletion(config: LlmConfig, input: GenerateInput) {
  let response = await callChatCompletions(config, input, "json_schema");

  // 仅在服务明确表示不支持 response_format 时降级；模型名等真实 400 立即失败
  for (const fallbackFormat of ["json_object", "none"] as const) {
    if (response.ok) break;
    const detail = (await response.text()).slice(0, 300);
    if (!isResponseFormatUnsupported(response.status, detail)) {
      throw completionHttpError(response.status, detail);
    }
    response = await callChatCompletions(config, input, fallbackFormat);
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
    throw new AiError("AI 返回内容为空", "format");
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

  const content = await readCompletion(config, input);

  try {
    return {
      variants: parseTripPlanContent(content, input.days),
      source: "llm",
    };
  } catch (error) {
    // 仅对格式异常重试一次；网络/鉴权等错误直接抛出
    if (!(error instanceof AiError) || error.code !== "format") throw error;

    console.error(
      "[ai/generate] 首次解析失败，将重试一次：",
      error.message,
      `内容尾部：${content.slice(-200)}`,
    );

    const retryContent = await readCompletion(config, input);
    try {
      return {
        variants: parseTripPlanContent(retryContent, input.days),
        source: "llm",
        retried: true,
      };
    } catch (retryError) {
      if (retryError instanceof AiError && retryError.code === "format") {
        console.error(
          "[ai/generate] 重试后仍解析失败：",
          retryError.message,
          `内容尾部：${retryContent.slice(-200)}`,
        );
        throw new AiError(
          "AI 返回的行程格式异常，自动重试后仍无法解析，请稍后再试",
          "format",
        );
      }
      throw retryError;
    }
  }
}
