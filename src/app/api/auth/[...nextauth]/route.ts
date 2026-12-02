import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import {
  checkRateLimit,
  inspectRateLimit,
  resetRateLimit,
} from "@/lib/rate-limit";

const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_IP_LIMIT = 30;
const LOGIN_ACCOUNT_LIMIT = 5;

const handler = NextAuth(authOptions);

function getClientIp(request: Request) {
  // 转发头必须由部署环境的可信反向代理清理并覆写。
  const forwardedFor = request.headers.get("x-forwarded-for");
  return (
    forwardedFor?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  ).slice(0, 100);
}

async function getLoginAccount(request: Request) {
  try {
    const body = await request.clone().formData();
    const account = body.get("account");
    return typeof account === "string"
      ? account.trim().toLowerCase().slice(0, 254)
      : "";
  } catch {
    return "";
  }
}

async function getCredentialsLoginOutcome(request: Request, response: Response) {
  let resultUrl = response.headers.get("location");
  if (!resultUrl) {
    try {
      const body = (await response.clone().json()) as { url?: unknown };
      resultUrl = typeof body.url === "string" ? body.url : null;
    } catch {
      // 非 JSON 响应无法判断登录结果，不改变失败计数。
    }
  }

  if (resultUrl) {
    try {
      const url = new URL(resultUrl, request.url);
      return url.searchParams.has("error") ? "failure" : "success";
    } catch {
      return "unknown";
    }
  }

  return response.status === 401 || response.status === 403
    ? "failure"
    : "unknown";
}

function loginRateLimitResponse(request: Request, retryAfterSeconds: number) {
  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("error", "RateLimited");

  return NextResponse.json(
    { error: "登录尝试过于频繁，请稍后重试", url: loginUrl.toString() },
    {
      status: 429,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": String(retryAfterSeconds),
      },
    },
  );
}

export { handler as GET };

export async function POST(
  request: Request,
  context: { params: { nextauth: string[] } },
) {
  const { nextauth } = context.params;
  const isCredentialsLogin =
    nextauth.length === 2 &&
    nextauth[0] === "callback" &&
    nextauth[1] === "credentials";

  if (!isCredentialsLogin) return handler(request, context);

  const ip = getClientIp(request);
  const ipKey = `login:ip:${ip}`;
  const ipOptions = { limit: LOGIN_IP_LIMIT, windowMs: LOGIN_WINDOW_MS };
  const ipResult = inspectRateLimit(ipKey, ipOptions);
  if (!ipResult.allowed) {
    return loginRateLimitResponse(request, ipResult.retryAfterSeconds);
  }

  const account = await getLoginAccount(request);
  const accountKey = account ? `login:account:${ip}:${account}` : null;
  const accountOptions = {
    limit: LOGIN_ACCOUNT_LIMIT,
    windowMs: LOGIN_WINDOW_MS,
  };
  if (accountKey) {
    const accountResult = inspectRateLimit(accountKey, accountOptions);
    if (!accountResult.allowed) {
      return loginRateLimitResponse(request, accountResult.retryAfterSeconds);
    }
  }

  const response = (await handler(request, context)) as Response;
  const outcome = await getCredentialsLoginOutcome(request, response);
  if (outcome === "success") {
    resetRateLimit(ipKey);
    if (accountKey) resetRateLimit(accountKey);
  } else if (outcome === "failure") {
    // 只有认证失败才计数，避免正常登录也消耗失败额度。
    checkRateLimit(ipKey, ipOptions);
    if (accountKey) checkRateLimit(accountKey, accountOptions);
  }

  return response;
}
