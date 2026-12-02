import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function pickEnv(...names: string[]) {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return "";
}

/**
 * 地图 Key 由平台统一配置：所有登录用户共享服务端额度，
 * 无需各自申请或填写高德 Key。
 */
export async function GET() {
  const key = pickEnv("AMAP_JS_KEY", "NEXT_PUBLIC_AMAP_JS_KEY");
  const securityCode = pickEnv(
    "AMAP_SECURITY_CODE",
    "NEXT_PUBLIC_AMAP_SECURITY_CODE",
  );

  return NextResponse.json(
    { enabled: Boolean(key), key, securityCode },
    { headers: { "Cache-Control": "private, max-age=300" } },
  );
}
