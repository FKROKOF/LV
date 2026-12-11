import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { convergeRegionName } from "@/lib/region";

const TRANSPORT_MODES = ["", "plane", "train", "car"];

function parseDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function readPhotoKeys(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const trip = await prisma.trip.findFirst({
    where: { id: params.id, userId: session.user.id },
    select: { id: true, startDate: true, endDate: true },
  });
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!body) {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  const data: {
    title?: string;
    destination?: string;
    startDate?: Date;
    endDate?: Date;
    days?: number;
    distance?: number;
    transportMode?: string;
  } = {};

  if (body.title !== undefined) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length > 60) {
      return NextResponse.json({ error: "旅行名称需在 1-60 字之间" }, { status: 400 });
    }
    data.title = title;
  }

  if (body.destination !== undefined) {
    // 与新建行程保持一致：POI 后缀（「杭州市站」「北京市人民政府(旧址)」）收敛成行政区名
    const destination = convergeRegionName(
      typeof body.destination === "string" ? body.destination : "",
    );
    if (!destination || destination.length > 30) {
      return NextResponse.json({ error: "城市需在 1-30 字之间" }, { status: 400 });
    }
    data.destination = destination;
  }

  const startDate = body.startDate === undefined ? undefined : parseDate(body.startDate);
  const endDate = body.endDate === undefined ? undefined : parseDate(body.endDate);
  if (body.startDate !== undefined && !startDate) {
    return NextResponse.json({ error: "开始日期格式不正确" }, { status: 400 });
  }
  if (body.endDate !== undefined && !endDate) {
    return NextResponse.json({ error: "结束日期格式不正确" }, { status: 400 });
  }
  const effectiveStartDate = startDate ?? trip.startDate;
  const effectiveEndDate = endDate ?? trip.endDate;
  if (
    effectiveStartDate &&
    effectiveEndDate &&
    effectiveEndDate < effectiveStartDate
  ) {
    return NextResponse.json({ error: "结束日期不能早于开始日期" }, { status: 400 });
  }
  if (startDate) data.startDate = startDate;
  if (endDate) data.endDate = endDate;
  if ((startDate || endDate) && effectiveStartDate && effectiveEndDate) {
    data.days =
      Math.round(
        (effectiveEndDate.getTime() - effectiveStartDate.getTime()) /
          86_400_000,
      ) + 1;
  }

  if (body.distance !== undefined) {
    const distance = Number(body.distance);
    if (!Number.isFinite(distance) || distance < 0 || distance > 100_000) {
      return NextResponse.json({ error: "总里程不合法" }, { status: 400 });
    }
    data.distance = distance;
  }

  if (body.transportMode !== undefined) {
    if (
      typeof body.transportMode !== "string" ||
      !TRANSPORT_MODES.includes(body.transportMode)
    ) {
      return NextResponse.json({ error: "出行方式不合法" }, { status: 400 });
    }
    data.transportMode = body.transportMode;
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "没有需要更新的内容" }, { status: 400 });
  }

  const updated = await prisma.trip.update({
    where: { id: trip.id },
    data,
    select: {
      id: true,
      title: true,
      destination: true,
      startDate: true,
      endDate: true,
      days: true,
      distance: true,
      transportMode: true,
    },
  });

  return NextResponse.json(updated);
}

export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const trip = await prisma.trip.findFirst({
    where: { id: params.id, userId: session.user.id },
    select: {
      id: true,
      checkIns: { select: { photos: true } },
      photos: { select: { localDbKey: true } },
    },
  });
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  const photoKeys = Array.from(
    new Set([
      ...trip.checkIns.flatMap((checkIn) => readPhotoKeys(checkIn.photos)),
      ...trip.photos.map((photo) => photo.localDbKey),
    ]),
  ).filter((key) => key.startsWith("photo_"));

  await prisma.trip.delete({ where: { id: trip.id } });

  return NextResponse.json({ ok: true, photoKeys });
}
