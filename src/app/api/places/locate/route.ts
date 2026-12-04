import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { geocodePlace } from "@/lib/amap/server";
import { amapErrorResponse } from "@/lib/amap/http";

/**
 * 点击时间线地点时调用：地理编码/POI 搜索，并把坐标回写到 Place。
 */
export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const placeId = typeof body?.placeId === "string" ? body.placeId : null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const city = typeof body?.city === "string" ? body.city.trim() : undefined;

  if (!name) {
    return NextResponse.json({ error: "缺少地点名称" }, { status: 400 });
  }

  if (placeId) {
    const owned = await prisma.place.findFirst({
      where: {
        id: placeId,
        itinerary: { trip: { userId: session.user.id } },
      },
      select: { id: true },
    });
    if (!owned) {
      return NextResponse.json({ error: "地点不存在" }, { status: 404 });
    }
  }

  try {
    const resolved = await geocodePlace(name.slice(0, 60), city);

    if (placeId) {
      await prisma.place.update({
        where: { id: placeId },
        data: {
          lat: resolved.lat,
          lng: resolved.lng,
          address: resolved.address,
          amapPoiId: resolved.poiId,
        },
      });
    }

    return NextResponse.json({ ...resolved, placeId });
  } catch (error) {
    return amapErrorResponse(error);
  }
}
