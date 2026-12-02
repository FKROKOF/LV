import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSeasonalTheme } from "@/lib/themes";
import { isPreferenceId, parsePreferences } from "@/lib/preferences";

const VIEW_MODES = ["footprint", "pages"];

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { preferences: true },
  });

  return NextResponse.json({
    preferences: parsePreferences(user?.preferences),
  });
}

export async function PATCH(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    theme?: unknown;
    viewMode?: unknown;
    preferences?: unknown;
  } | null;

  if (!body) {
    return NextResponse.json({ error: "请求内容无效" }, { status: 400 });
  }

  const data: { theme?: string; viewMode?: string; preferences?: string } = {};

  if (body.theme !== undefined) {
    if (!isSeasonalTheme(body.theme)) {
      return NextResponse.json({ error: "无效的主题" }, { status: 400 });
    }
    data.theme = body.theme;
  }

  if (body.viewMode !== undefined) {
    if (
      typeof body.viewMode !== "string" ||
      !VIEW_MODES.includes(body.viewMode)
    ) {
      return NextResponse.json({ error: "无效的视图模式" }, { status: 400 });
    }
    data.viewMode = body.viewMode;
  }

  if (body.preferences !== undefined) {
    if (
      !Array.isArray(body.preferences) ||
      !body.preferences.every(isPreferenceId)
    ) {
      return NextResponse.json({ error: "无效的旅行偏好" }, { status: 400 });
    }
    data.preferences = JSON.stringify(Array.from(new Set(body.preferences)));
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "没有可更新的设置" }, { status: 400 });
  }

  const user = await prisma.user.update({
    where: { id: session.user.id },
    data,
    select: { theme: true, viewMode: true, preferences: true },
  });

  return NextResponse.json({
    theme: user.theme,
    viewMode: user.viewMode,
    preferences: parsePreferences(user.preferences),
  });
}
