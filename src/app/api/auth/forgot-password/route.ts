import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

const PHONE_RE = /^1[3-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/auth/forgot-password
 * body: { account }
 * 合法账号 → 返回 { question: string }，不存在返回统一 400 防枚举
 */
export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = checkRateLimit(`forgot-password:${ip}`, {
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "请求过于频繁，请稍后再试" },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    account?: unknown;
  } | null;
  const account = typeof body?.account === "string" ? body.account.trim() : "";
  if (!account) {
    return NextResponse.json({ error: "请输入手机号或邮箱" }, { status: 400 });
  }

  const isPhone = PHONE_RE.test(account);
  const isEmail = EMAIL_RE.test(account);
  if (!isPhone && !isEmail) {
    return NextResponse.json(
      { error: "请输入有效的手机号或邮箱" },
      { status: 400 },
    );
  }

  const normalized = isEmail ? account.toLowerCase() : account;

  const user = await prisma.user.findFirst({
    where: isPhone ? { phone: normalized } : { email: normalized },
    select: { securityQuestion: true, securityAnswerHash: true },
  });

  // 账号不存在 → 返回统一文案，避免枚举
  if (!user) {
    return NextResponse.json(
      { error: "该账号暂未注册" },
      { status: 400 },
    );
  }
  if (!user.securityQuestion || !user.securityAnswerHash) {
    return NextResponse.json(
      {
        error:
          "该账号未设置找回问题，请联系客服或使用其他方式找回",
      },
      { status: 400 },
    );
  }

  return NextResponse.json({ question: user.securityQuestion });
}
