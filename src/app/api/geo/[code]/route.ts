import { NextResponse } from "next/server";
import { geoResponseHeaders, loadGeoJson, normalizeGeoCode } from "@/lib/geo";

/**
 * GET /api/geo/650000
 * 省级 / 全国行政区划 GeoJSON。
 *
 * 用路径参数而不是 ?code=xxx，保证缓存键唯一：
 * 线上曾因为带 query 的响应被 CDN 按路径复用，点任何省份都返回同一份地图。
 */
export async function GET(
  _req: Request,
  { params }: { params: { code?: string } },
) {
  const code = normalizeGeoCode(params?.code);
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
