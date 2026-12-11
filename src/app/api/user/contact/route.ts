import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const PHONE_RE = /^1[3-9]\d{9}$/;

/**
 * 绑定 / 解绑联系方式。
 *
 * 当前是本地测试流程：不发送验证码、不真正验证归属，只把值存进
 * User.contactEmail / contactPhone 供界面展示。这两个字段不参与登录，
 * 因此不会像直接改 email / phone 那样把账号的登录方式搞坏。
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | { type?: unknown; value?: unknown }
    | null;
  const type = body?.type;
  const rawValue = typeof body?.value === "string" ? body.value.trim() : "";

  if (type !== "email" && type !== "phone") {
    return NextResponse.json({ error: "参数不正确" }, { status: 400 });
  }

  // 空值 = 解绑
  if (!rawValue) {
    await prisma.user.update({
      where: { id: session.user.id },
      data: type === "email" ? { contactEmail: null } : { contactPhone: null },
    });
    return NextResponse.json({ ok: true, type, value: null });
  }

  if (type === "email" && !EMAIL_RE.test(rawValue)) {
    return NextResponse.json(
      { error: "邮箱格式不正确" },
      { status: 400 },
    );
  }
  if (type === "phone" && !PHONE_RE.test(rawValue)) {
    return NextResponse.json(
      { error: "请输入 11 位大陆手机号" },
      { status: 400 },
    );
  }

  // 同一联系方式不允许被两个账号占用
  const conflict = await prisma.user.findFirst({
    where:
      type === "email"
        ? { contactEmail: rawValue, NOT: { id: session.user.id } }
        : { contactPhone: rawValue, NOT: { id: session.user.id } },
    select: { id: true },
  });
  if (conflict) {
    return NextResponse.json(
      { error: type === "email" ? "该邮箱已被其他账号绑定" : "该手机号已被其他账号绑定" },
      { status: 409 },
    );
  }

  const user = await prisma.user.update({
    where: { id: session.user.id },
    data: type === "email" ? { contactEmail: rawValue } : { contactPhone: rawValue },
    select: { contactEmail: true, contactPhone: true },
  });

  return NextResponse.json({
    ok: true,
    type,
    value: type === "email" ? user.contactEmail : user.contactPhone,
  });
}
