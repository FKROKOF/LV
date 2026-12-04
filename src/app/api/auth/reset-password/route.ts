import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";

const PHONE_RE = /^1[3-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 64;

/**
 * POST /api/auth/reset-password
 * body: { account, securityAnswer, newPassword }
 * 校验答案 → 修改密码
 */
export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = checkRateLimit(`reset-password:${ip}`, {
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
    securityAnswer?: unknown;
    newPassword?: unknown;
  } | null;
  const account = typeof body?.account === "string" ? body.account.trim() : "";
  const securityAnswer =
    typeof body?.securityAnswer === "string"
      ? body.securityAnswer.trim()
      : "";
  const newPassword =
    typeof body?.newPassword === "string" ? body.newPassword : "";

  if (!account || !securityAnswer || !newPassword) {
    return NextResponse.json(
      { error: "请完整填写账号、答案和新密码" },
      { status: 400 },
    );
  }

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `密码至少 ${MIN_PASSWORD_LENGTH} 位` },
      { status: 400 },
    );
  }
  if (newPassword.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `密码不能超过 ${MAX_PASSWORD_LENGTH} 位` },
      { status: 400 },
    );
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
    select: { id: true, securityAnswerHash: true },
  });
  if (!user || !user.securityAnswerHash) {
    return NextResponse.json(
      { error: "账号或密码找回信息不正确" },
      { status: 400 },
    );
  }

  const answerOk = await bcrypt.compare(
    securityAnswer.toLowerCase(),
    user.securityAnswerHash,
  );
  if (!answerOk) {
    return NextResponse.json(
      { error: "私密答案不正确" },
      { status: 400 },
    );
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  return NextResponse.json({ ok: true });
}
