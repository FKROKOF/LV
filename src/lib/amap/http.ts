import { NextResponse } from "next/server";
import {
  AmapNotConfiguredError,
  AmapUpstreamError,
} from "@/lib/amap/server";

export function amapErrorResponse(error: unknown) {
  if (error instanceof AmapNotConfiguredError) {
    return NextResponse.json(
      {
        error: error.message,
        code: "AMAP_NOT_CONFIGURED",
        hint: "请在 .env 填写 AMAP_WEB_SERVICE_KEY（高德 Web 服务 Key）",
      },
      { status: 503 },
    );
  }

  if (error instanceof AmapUpstreamError) {
    return NextResponse.json(
      { error: error.message, code: "AMAP_UPSTREAM" },
      { status: 502 },
    );
  }

  console.error("[amap]", error);
  return NextResponse.json(
    { error: "地图服务暂时不可用，请稍后重试", code: "AMAP_UNKNOWN" },
    { status: 500 },
  );
}
