import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { randomBytes } from "node:crypto";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

async function getOwnedTrip(tripId: string, userId: string) {
  return prisma.trip.findFirst({
    where: { id: tripId, userId },
    select: { id: true, shareToken: true },
  });
}

export async function GET(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const trip = await getOwnedTrip(params.id, session.user.id);
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  return NextResponse.json({
    token: trip.shareToken,
    enabled: Boolean(trip.shareToken),
  });
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const trip = await getOwnedTrip(params.id, session.user.id);
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  const token = trip.shareToken ?? randomBytes(18).toString("base64url");
  if (!trip.shareToken) {
    await prisma.trip.update({
      where: { id: trip.id },
      data: { shareToken: token, shareCreatedAt: new Date() },
    });
  }

  return NextResponse.json({
    token,
    url: new URL(`/share/${token}`, request.url).toString(),
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const trip = await getOwnedTrip(params.id, session.user.id);
  if (!trip) {
    return NextResponse.json({ error: "行程不存在" }, { status: 404 });
  }

  await prisma.trip.update({
    where: { id: trip.id },
    data: { shareToken: null, shareCreatedAt: null },
  });

  return NextResponse.json({ token: null, enabled: false });
}
