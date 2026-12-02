import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readCheckInPhotoReferences } from "@/lib/photo-metadata";

const MAX_SCAN_KEYS = 2_000;

/** 浏览器提供本账号的 IndexedDB Key，服务端只返回数据库中已不存在引用的项。 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  if (!Array.isArray(body?.keys) || body.keys.length > MAX_SCAN_KEYS) {
    return NextResponse.json({ error: "照片扫描列表不正确" }, { status: 400 });
  }

  const prefix = `photo_${session.user.id}_`;
  const keys = Array.from(new Set(body.keys));
  if (
    keys.some(
      (key) =>
        typeof key !== "string" || !key.startsWith(prefix) || key.length > 200,
    )
  ) {
    return NextResponse.json({ error: "照片归属校验失败" }, { status: 400 });
  }
  const candidates = keys as string[];
  if (candidates.length === 0) {
    return NextResponse.json({ orphanKeys: [] });
  }

  const [metadata, legacyCheckIns] = await Promise.all([
    prisma.photoMeta.findMany({
      where: {
        localDbKey: { in: candidates },
        trip: { userId: session.user.id },
      },
      select: { localDbKey: true },
    }),
    // 兼容尚未回填的旧数据，扫描时绝不误删仍被打卡引用的 Blob
    prisma.checkIn.findMany({
      where: { userId: session.user.id },
      select: { photos: true },
    }),
  ]);

  const retained = new Set(metadata.map((item) => item.localDbKey));
  for (const checkIn of legacyCheckIns) {
    for (const key of readCheckInPhotoReferences(checkIn.photos)) {
      if (key.startsWith(prefix)) retained.add(key);
    }
  }

  return NextResponse.json(
    { orphanKeys: candidates.filter((key) => !retained.has(key)) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
