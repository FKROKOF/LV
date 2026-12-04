import { NextResponse } from "next/server";

const DATAV_BASE = "https://geo.datav.aliyun.com/areas_v3/bound";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code") ?? "100000";
  const full = url.searchParams.get("full") !== "false"; // 默认 _full.json
  const suffix = full ? "_full.json" : ".json";
  const target = `${DATAV_BASE}/${code}${suffix}`;

  try {
    const r = await fetch(target, { next: { revalidate: 60 * 60 * 24 * 7 } });
    if (!r.ok) {
      return NextResponse.json(
        { error: `upstream ${r.status}` },
        { status: r.status },
      );
    }
    const data = await r.json();
    return NextResponse.json(data, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=604800, s-maxage=604800",
      },
    });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "fetch failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
