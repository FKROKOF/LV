import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  MAX_CITY_TICKET_NOTES,
  buildCityTickets,
  normalizeCityName,
} from "@/lib/tickets";
import {
  TICKET_COLORS,
  TICKET_TEMPLATES,
} from "@/components/tickets/ticket-styles";

/** 按城市聚合当前用户的全部 CheckIn，可带 ?city=城市名 查单个票根 */
export async function GET(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const cityFilter = normalizeCityName(
    new URL(request.url).searchParams.get("city"),
  );

  const [checkIns, notes] = await Promise.all([
    prisma.checkIn.findMany({
      where: { userId: session.user.id },
      orderBy: { visitDate: "asc" },
      select: {
        city: true,
        province: true,
        country: true,
        lat: true,
        lng: true,
        visitDate: true,
        photos: true,
        photoMetadata: { select: { localDbKey: true } },
        trip: { select: { destination: true } },
      },
    }),
    prisma.cityTicket.findMany({
      where: { userId: session.user.id },
      select: { cityName: true, notes: true, updatedAt: true },
    }),
  ]);

  const tickets = buildCityTickets(checkIns, notes);
  const result = cityFilter
    ? tickets.filter((ticket) => ticket.cityName === cityFilter)
    : tickets;

  if (cityFilter && result.length === 0) {
    return NextResponse.json({ error: "这个城市还没有票根" }, { status: 404 });
  }

  return NextResponse.json({ tickets: result });
}

/** 保存票根备注、封面与票面覆盖项；只影响票根展示，不改动真实打卡数据 */
export async function PATCH(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const cityName = normalizeCityName(
    typeof body?.cityName === "string" ? body.cityName : null,
  );

  if (!cityName) {
    return NextResponse.json({ error: "缺少城市名称" }, { status: 400 });
  }

  const notes =
    typeof body?.notes === "string"
      ? body.notes.trim().slice(0, MAX_CITY_TICKET_NOTES)
      : undefined;

  const coverPhotoUrl =
    body?.coverPhotoUrl === null
      ? null
      : typeof body?.coverPhotoUrl === "string"
        ? body.coverPhotoUrl.trim().slice(0, 2048) || null
        : undefined;

  const customPhotoCount =
    body?.customPhotoCount === null
      ? null
      : typeof body?.customPhotoCount === "number" &&
          Number.isFinite(body.customPhotoCount)
        ? Math.max(0, Math.round(body.customPhotoCount))
        : undefined;

  const customDistance =
    body?.customDistance === null
      ? null
      : typeof body?.customDistance === "number" &&
          Number.isFinite(body.customDistance)
        ? Math.max(0, body.customDistance)
        : undefined;

  const parseDate = (value: unknown) => {
    if (value === null) return null;
    if (typeof value !== "string" || !value) return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  };

  const customStartDate = parseDate(body?.customStartDate);
  const customEndDate = parseDate(body?.customEndDate);

  const templateStyle =
    typeof body?.templateStyle === "string" &&
    TICKET_TEMPLATES.some((item) => item.id === body.templateStyle)
      ? body.templateStyle
      : undefined;

  const themeColor =
    typeof body?.themeColor === "string" &&
    TICKET_COLORS.some((item) => item.id === body.themeColor)
      ? body.themeColor
      : undefined;

  if (
    typeof coverPhotoUrl === "string" &&
    coverPhotoUrl.startsWith("photo_")
  ) {
    if (!coverPhotoUrl.startsWith(`photo_${session.user.id}_`)) {
      return NextResponse.json({ error: "封面照片不属于当前账号" }, { status: 400 });
    }
    const ownedPhoto = await prisma.photoMeta.findFirst({
      where: {
        localDbKey: coverPhotoUrl,
        trip: { userId: session.user.id },
      },
      select: { id: true },
    });
    if (!ownedPhoto) {
      return NextResponse.json({ error: "封面照片不存在" }, { status: 400 });
    }
  }

  try {
    const checkIns = await prisma.checkIn.findMany({
      where: { userId: session.user.id },
      orderBy: { visitDate: "asc" },
      select: {
        city: true,
        province: true,
        country: true,
        lat: true,
        lng: true,
        visitDate: true,
        photos: true,
        photoMetadata: { select: { localDbKey: true } },
        trip: { select: { destination: true } },
      },
    });
    const hasCityCheckIn = buildCityTickets(checkIns, []).some(
      (ticket) => ticket.cityName === cityName,
    );
    if (!hasCityCheckIn) {
      return NextResponse.json(
        { error: "该城市还没有打卡记录，请先完成打卡后再保存票根" },
        { status: 422 },
      );
    }

    const ticket = await prisma.cityTicket.upsert({
      where: { userId_cityName: { userId: session.user.id, cityName } },
      create: {
        userId: session.user.id,
        cityName,
        notes: notes ?? "",
        coverPhotoUrl: coverPhotoUrl ?? null,
        customPhotoCount: customPhotoCount ?? null,
        customDistance: customDistance ?? null,
        customStartDate: customStartDate ?? null,
        customEndDate: customEndDate ?? null,
        templateStyle: templateStyle ?? "classic",
        themeColor: themeColor ?? "default",
      },
      update: {
        notes,
        coverPhotoUrl,
        customPhotoCount,
        customDistance,
        customStartDate,
        customEndDate,
        templateStyle,
        themeColor,
      },
      select: {
        cityName: true,
        notes: true,
        coverPhotoUrl: true,
        customPhotoCount: true,
        customDistance: true,
        customStartDate: true,
        customEndDate: true,
        templateStyle: true,
        themeColor: true,
        updatedAt: true,
      },
    });

    revalidatePath("/footprints");
    revalidatePath("/tickets/edit");
    return NextResponse.json({ ticket });
  } catch {
    return NextResponse.json({ error: "票根保存失败" }, { status: 500 });
  }
}
