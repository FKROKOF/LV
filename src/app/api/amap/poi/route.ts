import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { geocodePlace } from "@/lib/amap/server";
import { amapErrorResponse } from "@/lib/amap/http";
import { checkTokenBucket } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const rateLimit = checkTokenBucket(`amap:user:${session.user.id}`, {
    capacity: 60,
    refillTokensPerSecond: 1,
  });
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "地图请求过于频繁，请稍后重试", code: "AMAP_RATE_LIMITED" },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      },
    );
  }

  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name")?.trim();
  const city = searchParams.get("city")?.trim() || undefined;

  if (!name) {
    return NextResponse.json({ error: "缺少地点名称" }, { status: 400 });
  }

  try {
    const place = await geocodePlace(name.slice(0, 60), city);
    return NextResponse.json(place);
  } catch (error) {
    return amapErrorResponse(error);
  }
}
