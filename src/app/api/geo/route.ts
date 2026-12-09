import { NextResponse, type NextRequest } from "next/server";
import { geoResponseHeaders, loadGeoJson, normalizeGeoCode } from "@/lib/geo";

/**
 * GET /api/geo?code=650000
 *
 * 对外请使用 `/api/geo/650000`（由 next.config 的 rewrite 转发到这里）。
 * 之所以不直接暴露带 query 的地址：线上曾因为带 query 的响应被按路径缓存，
 * 导致所有省份都返回同一份数据（点新疆进的是陕西）。
 */
export async function GET(req: NextRequest) {
  // rewrite 过来的请求，query 挂在 nextUrl 上；直接用 new URL(req.url) 可能丢参数
  const code = normalizeGeoCode(
    req.nextUrl?.searchParams.get("code") ??
      new URL(req.url).searchParams.get("code") ??
      "100000",
  );
  if (!code) {
    return NextResponse.json({ error: "行政区划代码不合法" }, { status: 400 });
  }

  try {
    const data = await loadGeoJson(code);
    return NextResponse.json(data, { headers: geoResponseHeaders() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "fetch failed";
    return NextResponse.json(
      { error: message },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
