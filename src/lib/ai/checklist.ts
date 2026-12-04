import { AiError } from "@/lib/ai/errors";

const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_TOKENS = 1500;
const MAX_ITEMS = 15;

const CHECKLIST_CATEGORIES = ["证件", "电子设备", "衣物", "其他"] as const;

export type ChecklistDraft = {
  text: string;
  category: string;
};

export type ChecklistInput = {
  destination: string;
  days: number;
  season: string;
};

export type ChecklistResult = {
  items: ChecklistDraft[];
  source: "llm" | "mock";
  notice?: string;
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

function buildSystemPrompt() {
  return [
    "你是一位资深的旅行准备助手，擅长根据目的地、天数和季节列出行前必备清单。",
    "你只输出合法 JSON，不要输出 Markdown 代码块或任何解释文字。",
  ].join("\n");
}

function buildUserPrompt({ destination, days, season }: ChecklistInput) {
  return [
    `请根据目的地「${destination}」和天数「${days}」天（出行季节：${season}），为用户生成一份精简实用的旅行准备清单。`,
    "要求：",
    "1. 返回 JSON 对象，按分类归类；分类只能使用：证件、电子设备、衣物、其他；",
    "2. 每个分类对应一个字符串数组；",
    `3. 所有分类合计最多 ${MAX_ITEMS} 项，避免重复，每项不超过 15 个字；`,
    "4. 结合目的地气候和季节给出有针对性的物品；",
    "5. 只输出 JSON，例如：{\"证件\":[\"身份证\"],\"电子设备\":[\"充电器\"]}",
  ].join("\n");
}

async function callChatCompletions(
  config: LlmConfig,
  input: ChecklistInput,
  useJsonMode: boolean,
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
      temperature: 0.5,
      max_tokens: MAX_OUTPUT_TOKENS,
      messages: [
        { role: "system", content: buildSystemPrompt() },
        { role: "user", content: buildUserPrompt(input) },
      ],
      ...(useJsonMode ? { response_format: { type: "json_object" } } : {}),
    }),
  });
}

async function readCompletion(config: LlmConfig, input: ChecklistInput) {
  let response = await callChatCompletions(config, input, true);

  // 兼容不支持 response_format 的服务
  if (response.status === 400 || response.status === 422) {
    response = await callChatCompletions(config, input, false);
  }

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new AiError(
      `AI 服务调用失败（HTTP ${response.status}）${detail ? `：${detail}` : ""}`,
      "upstream",
    );
  }

  const data = (await response.json().catch(() => null)) as {
    choices?: { message?: { content?: string }; finish_reason?: string }[];
  } | null;

  const choice = data?.choices?.[0];
  const content = choice?.message?.content;
  if (!content || !content.trim()) {
    throw new AiError("AI 返回内容为空", "format");
  }
  if (choice?.finish_reason === "length") {
    throw new AiError("AI 输出超出长度限制，请稍后再试", "upstream");
  }

  return content;
}

function normalizeCategory(raw: string): string {
  const value = raw.trim();
  if (value.includes("证件")) return "证件";
  if (value.includes("电子") || value.includes("数码")) return "电子设备";
  if (value.includes("衣物") || value.includes("服装")) return "衣物";
  return "其他";
}

function stripCodeFence(content: string) {
  const trimmed = content.trim();
  const matched = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return matched ? matched[1] : trimmed;
}

/** 解析模型返回的 JSON，兼容「按分类归类」和「{ items: [...] }」两种结构 */
export function parseChecklistContent(content: string): ChecklistDraft[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFence(content));
  } catch {
    throw new AiError("AI 返回的清单不是合法 JSON", "format");
  }

  const collected = new Map<string, string>();

  const push = (rawText: unknown, rawCategory: unknown) => {
    if (typeof rawText !== "string") return;
    const text = rawText.replace(/^[-•\d.\s]+/, "").trim().slice(0, 60);
    if (!text || collected.has(text)) return;
    collected.set(
      text,
      normalizeCategory(typeof rawCategory === "string" ? rawCategory : ""),
    );
  };

  if (Array.isArray(parsed)) {
    for (const entry of parsed) {
      if (entry && typeof entry === "object") {
        const record = entry as Record<string, unknown>;
        push(record.text ?? record.name, record.category);
      }
    }
  } else if (parsed && typeof parsed === "object") {
    const record = parsed as Record<string, unknown>;

    if (Array.isArray(record.items)) {
      for (const entry of record.items) {
        if (entry && typeof entry === "object") {
          const item = entry as Record<string, unknown>;
          push(item.text ?? item.name, item.category);
        }
      }
    } else {
      for (const [group, value] of Object.entries(record)) {
        if (Array.isArray(value)) {
          for (const entry of value) {
            push(entry, group);
          }
        }
      }
    }
  }

  if (collected.size === 0) {
    throw new AiError("AI 没有返回可用的清单项", "format");
  }

  return Array.from(collected.entries())
    .slice(0, MAX_ITEMS)
    .map(([text, category]) => ({ text, category }));
}

function buildMockChecklist(input: ChecklistInput): ChecklistDraft[] {
  const items: ChecklistDraft[] = [
    { text: "身份证 / 护照", category: "证件" },
    { text: "酒店与车票确认单", category: "证件" },
    { text: "手机充电器", category: "电子设备" },
    { text: "充电宝", category: "电子设备" },
    { text: "洗漱用品", category: "其他" },
  ];

  if (input.days >= 3) {
    items.push({ text: "换洗衣物", category: "衣物" });
  }
  if (["春", "秋"].includes(input.season)) {
    items.push({ text: "薄外套", category: "衣物" });
  }
  if (input.season === "冬") {
    items.push({ text: "保暖外套", category: "衣物" });
  }
  if (["夏", "秋"].includes(input.season)) {
    items.push({ text: "防晒霜", category: "其他" });
  }

  return items;
}

export async function generateChecklist(
  input: ChecklistInput,
): Promise<ChecklistResult> {
  const config = getLlmConfig();

  if (!config) {
    await delay(500);
    return {
      items: buildMockChecklist(input),
      source: "mock",
      notice: "未配置 OPENAI_API_KEY，已生成示例清单",
    };
  }

  let content = await readCompletion(config, input);

  try {
    return { items: parseChecklistContent(content), source: "llm" };
  } catch (error) {
    if (!(error instanceof AiError) || error.code !== "format") throw error;

    // 格式异常时重试一次
    content = await readCompletion(config, input);
    try {
      return { items: parseChecklistContent(content), source: "llm" };
    } catch (retryError) {
      if (retryError instanceof AiError && retryError.code === "format") {
        throw new AiError(
          "AI 返回的清单格式异常，自动重试后仍无法解析，请稍后再试",
          "format",
        );
      }
      throw retryError;
    }
  }
}

export { CHECKLIST_CATEGORIES, MAX_ITEMS };
