import { generateItineraries } from "../../src/lib/ai/generate";
import type { GenerateJobResult } from "../../src/lib/ai/background";
import {
  toFinalizeAuth,
  verifyGenerateJob,
} from "../../src/lib/ai/background";

/**
 * 行程生成后台函数。
 *
 * Netlify 同步函数上限 60 秒，而 Next.js API Route 实测在 30.87 秒
 * 就被平台掐断，7 天以上的三套方案必然超时。background function
 * 上限 15 分钟且立即返回 202，因此把 AI 调用放在这里。
 *
 * 刻意不引用 Prisma：后台函数与 Next.js 的打包方式不同，带上
 * @prisma/client 需要额外配置 native 引擎。这里只跑纯 AI 逻辑，
 * 结果通过 HTTP 回调 /api/internal/trips/finalize 落库。
 */

const FINALIZE_PATH = "/api/internal/trips/finalize";
const CALLBACK_RETRY = 2;

function resolveBaseUrl(requestUrl: string): string {
  const configured = process.env.URL?.trim() || process.env.DEPLOY_PRIME_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return new URL(requestUrl).origin;
}

async function postFinalize(
  base: string,
  body: Record<string, unknown>,
): Promise<void> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= CALLBACK_RETRY; attempt += 1) {
    try {
      const response = await fetch(`${base}${FINALIZE_PATH}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.ok) return;
      lastError = new Error(`finalize responded ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    if (attempt < CALLBACK_RETRY) {
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    }
  }
  console.error("[generate-trip-background] 回写失败", lastError);
}

export default async (request: Request) => {
  const startedAt = Date.now();

  let payload: unknown = null;
  try {
    payload = await request.json();
  } catch {
    console.error("[generate-trip-background] 请求体不是合法 JSON");
    return;
  }

  const job = verifyGenerateJob(payload);
  if (!job) {
    console.error("[generate-trip-background] 任务签名无效或已过期，已忽略");
    return;
  }

  const base = resolveBaseUrl(request.url);
  const auth = toFinalizeAuth(job);

  console.info(
    `[generate-trip-background] 开始 trip=${job.tripId} days=${job.input.days}`,
  );

  try {
    const result = await generateItineraries(job.input);
    const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.info(
      `[generate-trip-background] 完成 trip=${job.tripId} 耗时=${elapsed}s source=${result.source}`,
    );

    const normalized: GenerateJobResult = {
      variants: result.variants,
      source: result.source,
      notice: result.notice,
      retried: result.retried,
    };

    await postFinalize(base, { ...auth, ok: true, result: normalized });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "生成行程时发生未知错误";
    console.error("[generate-trip-background] 生成失败", error);
    await postFinalize(base, { ...auth, ok: false, message });
  }
};

/** 只声明用到的字段，避免为一行类型引入 @netlify/functions 依赖 */
type NetlifyFunctionConfig = {
  background?: boolean;
  path?: string;
};

export const config: NetlifyFunctionConfig = {
  background: true,
};
