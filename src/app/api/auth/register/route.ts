import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { generateUniqueFriendCode } from "@/lib/friend-code";

const PHONE_RE = /^1[3-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 64;
const MIN_ANSWER_LENGTH = 2;
const MAX_ANSWER_LENGTH = 40;

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limit = checkRateLimit(`register:${ip}`, {
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "注册过于频繁，请稍后再试" },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    account?: unknown;
    password?: unknown;
    nickname?: unknown;
    securityQuestion?: unknown;
    securityAnswer?: unknown;
  } | null;

  const account = typeof body?.account === "string" ? body.account.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const nickname =
    typeof body?.nickname === "string" ? body.nickname.trim().slice(0, 20) : "";
  const securityQuestion =
    typeof body?.securityQuestion === "string"
      ? body.securityQuestion.trim().slice(0, 60)
      : "";
  const securityAnswer =
    typeof body?.securityAnswer === "string"
      ? body.securityAnswer.trim().slice(0, MAX_ANSWER_LENGTH)
      : "";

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

  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `密码至少 ${MIN_PASSWORD_LENGTH} 位` },
      { status: 400 },
    );
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `密码不能超过 ${MAX_PASSWORD_LENGTH} 位` },
      { status: 400 },
    );
  }

  // 私密问题校验：要么都提供，要么都不提供
  if ((securityQuestion && !securityAnswer) || (!securityQuestion && securityAnswer)) {
    return NextResponse.json(
      { error: "私密问题和答案需要一起设置" },
      { status: 400 },
    );
  }
  if (securityAnswer && securityAnswer.length < MIN_ANSWER_LENGTH) {
    return NextResponse.json(
      { error: `答案至少 ${MIN_ANSWER_LENGTH} 位` },
      { status: 400 },
    );
  }

  const normalizedAccount = isEmail ? account.toLowerCase() : account;
  const duplicate = await prisma.user.findFirst({
    where: isPhone
      ? { phone: normalizedAccount }
      : { email: normalizedAccount },
    select: { id: true },
  });
  if (duplicate) {
    return NextResponse.json(
      { error: "该账号已注册，请直接登录" },
      { status: 409 },
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);

  try {
    const friendCode = await generateUniqueFriendCode();
    const securityAnswerHash = securityAnswer
      ? await bcrypt.hash(securityAnswer.toLowerCase(), 10)
      : null;
    const user = await prisma.user.create({
      data: {
        phone: isPhone ? normalizedAccount : null,
        email: isEmail ? normalizedAccount : null,
        passwordHash,
        friendCode,
        nickname: nickname || null,
        securityQuestion: securityQuestion || null,
        securityAnswerHash,
      },
      select: { id: true },
    });
    return NextResponse.json({ ok: true, id: user.id }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "该账号已注册，请直接登录" },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: "注册失败，请稍后重试" },
      { status: 500 },
    );
  }
}
