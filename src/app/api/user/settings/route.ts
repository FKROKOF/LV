import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isSeasonalTheme } from "@/lib/themes";

const VIEW_MODES = ["footprint", "pages"];

export async function PATCH(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    theme?: unknown;
    viewMode?: unknown;
  } | null;

  if (!body) {
    return NextResponse.json({ error: "请求内容无效" }, { status: 400 });
  }

  const data: { theme?: string; viewMode?: string } = {};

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

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "没有可更新的设置" }, { status: 400 });
  }

  const user = await prisma.user.update({
    where: { id: session.user.id },
    data,
    select: { theme: true, viewMode: true },
  });

  return NextResponse.json(user);
}
