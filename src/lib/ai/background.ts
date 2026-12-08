import { createHmac, timingSafeEqual } from "node:crypto";
import type { GenerateInput } from "@/lib/ai/prompt";
import type { TripVariant } from "@/lib/ai/schema";

/**
 * 行程生成任务的签名与载荷定义。
 *
 * 背景：Netlify 的 Next.js API Route 实测在 30.87 秒被平台掐断
 * （返回 `{"errorType":"Error"}`），而同步函数官方上限 60 秒、
 * 后台函数（background）上限 15 分钟。7 天以上的三套方案单次耗时
 * 必然超过 30 秒，因此生成动作必须搬到 background function 里执行。
 *
 * 拆成两段以避免后台函数打包 Prisma：
 * 1. API Route 建好 trip，把参数签名后投递给 background function；
 * 2. background function 只调 AI（纯逻辑，无数据库依赖），
 *    完成后回调 /api/internal/trips/finalize 写库。
 */

/** 任务载荷存活时间：后台函数上限 15 分钟，留 5 分钟余量 */
const JOB_TTL_MS = 20 * 60 * 1000;

const DEV_SECRET = "lv-local-dev-only";

export type GenerateJob = {
  tripId: string;
  userId: string;
  input: GenerateInput;
  /** 过期时间戳（毫秒） */
  exp: number;
  sig: string;
};

export type GenerateJobResult = {
  variants: TripVariant[];
  source: "llm" | "mock";
  notice?: string;
  retried?: boolean;
};

export type FinalizePayload = {
  tripId: string;
  userId: string;
  exp: number;
  sig: string;
  ok: boolean;
  /** ok=false 时的可读失败原因 */
  message?: string;
  result?: GenerateJobResult;
};

function getSecret(): string {
  return process.env.NEXTAUTH_SECRET?.trim() || DEV_SECRET;
}

function computeSignature(
  tripId: string,
  userId: string,
  exp: number,
): string {
  return createHmac("sha256", getSecret())
    .update(`${tripId}.${userId}.${exp}`)
    .digest("hex");
}

/** 生成投递给后台函数的任务（含签名） */
export function createGenerateJob(
  tripId: string,
  userId: string,
  input: GenerateInput,
): GenerateJob {
  const exp = Date.now() + JOB_TTL_MS;
  return { tripId, userId, input, exp, sig: computeSignature(tripId, userId, exp) };
}

/** 校验签名与有效期；不合法返回 null */
export function verifyGenerateJob(raw: unknown): GenerateJob | null {
  if (typeof raw !== "object" || raw === null) return null;
  const job = raw as Partial<GenerateJob>;
  if (
    typeof job.tripId !== "string" ||
    typeof job.userId !== "string" ||
    typeof job.exp !== "number" ||
    typeof job.sig !== "string" ||
    typeof job.input !== "object" ||
    job.input === null
  ) {
    return null;
  }
  if (job.exp < Date.now()) return null;

  const expected = computeSignature(job.tripId, job.userId, job.exp);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(job.sig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  return job as GenerateJob;
}

/** 把任务信息转成回调写库时使用的签名载荷 */
export function toFinalizeAuth(
  job: Pick<GenerateJob, "tripId" | "userId" | "exp" | "sig">,
): Pick<FinalizePayload, "tripId" | "userId" | "exp" | "sig"> {
  return {
    tripId: job.tripId,
    userId: job.userId,
    exp: job.exp,
    sig: job.sig,
  };
}

export function verifyFinalizePayload(raw: unknown): FinalizePayload | null {
  if (typeof raw !== "object" || raw === null) return null;
  const payload = raw as Partial<FinalizePayload>;
  if (
    typeof payload.tripId !== "string" ||
    typeof payload.userId !== "string" ||
    typeof payload.exp !== "number" ||
    typeof payload.sig !== "string" ||
    typeof payload.ok !== "boolean"
  ) {
    return null;
  }
  if (payload.exp < Date.now()) return null;

  const expected = computeSignature(
    payload.tripId,
    payload.userId,
    payload.exp,
  );
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(payload.sig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  return payload as FinalizePayload;
}
