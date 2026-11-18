import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { suggestPlaces } from "@/lib/amap/server";
import { amapErrorResponse } from "@/lib/amap/http";

export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const keyword = searchParams.get("q")?.trim();
  if (!keyword) return NextResponse.json({ items: [] });

  try {
    const items = await suggestPlaces(keyword.slice(0, 30), 6);
    return NextResponse.json({ items });
  } catch (error) {
    return amapErrorResponse(error);
  }
}
