import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { parseGuideCode } from "@/lib/companions";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }
  const userId = session.user.id;

  const body = await request.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code : "";
  const token = parseGuideCode(code);
  if (!token) {
    return NextResponse.json(
      { error: "口令格式不正确，应为 #ZY:xxxx#" },
      { status: 400 },
    );
  }

  const limit = checkRateLimit(`guide-import:${userId}`, {
    limit: 10,
    windowMs: 60 * 60 * 1000,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `操作太频繁，请 ${limit.retryAfterSeconds} 秒后再试` },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const source = await prisma.trip.findFirst({
    where: { shareToken: token },
    include: {
      itineraries: {
        include: { places: { orderBy: { sortOrder: "asc" } } },
      },
    },
  });
  if (!source) {
    return NextResponse.json(
      { error: "口令无效或行程已取消分享" },
      { status: 404 },
    );
  }
  if (source.userId === userId) {
    return NextResponse.json(
      { error: "这是你自己的行程，无需导入" },
      { status: 400 },
    );
  }

  const duplicated = await prisma.message.findFirst({
    where: {
      receiverId: userId,
      type: "share_guide",
      content: { contains: source.id },
    },
    select: { id: true },
  });
  if (duplicated) {
    return NextResponse.json(
      { error: "你已经导入过这份攻略了" },
      { status: 409 },
    );
  }

  const copy = await prisma.$transaction(async (tx) => {
    const trip = await tx.trip.create({
      data: {
        userId,
        title: source.title,
        origin: source.origin,
        destination: source.destination,
        destinations: source.destinations,
        destRegions: source.destRegions,
        days: source.days,
        budget: source.budget,
        budgetAmount: source.budgetAmount,
        startDate: source.startDate,
        endDate: source.endDate,
        durationDays: source.durationDays,
        durationNights: source.durationNights,
        arrivalTimeSlot: source.arrivalTimeSlot,
        departureTimeSlot: source.departureTimeSlot,
        arrivalExactTime: source.arrivalExactTime,
        departureExactTime: source.departureExactTime,
        hotelNeed: source.hotelNeed,
        hotelDetails: source.hotelDetails,
        hotelAddress: source.hotelAddress,
        hotelLat: source.hotelLat,
        hotelLng: source.hotelLng,
        travelKeywords: source.travelKeywords,
        travelPace: source.travelPace,
        transportPreference: source.transportPreference,
        adults: source.adults,
        children: source.children,
        preferences: source.preferences,
        customRequirements: source.customRequirements,
        status: "selected",
        isVisited: false,
        distance: source.distance,
        transportMode: source.transportMode,
      },
      select: { id: true, title: true },
    });

    for (const itinerary of source.itineraries) {
      const created = await tx.itinerary.create({
        data: {
          tripId: trip.id,
          variantLabel: itinerary.variantLabel,
          summary: itinerary.summary,
          days: itinerary.days,
          isSelected: itinerary.isSelected,
        },
        select: { id: true },
      });
      if (itinerary.places.length > 0) {
        await tx.place.createMany({
          data: itinerary.places.map((place) => ({
            itineraryId: created.id,
            dayIndex: place.dayIndex,
            sortOrder: place.sortOrder,
            name: place.name,
            category: place.category,
            address: place.address,
            lat: place.lat,
            lng: place.lng,
            amapPoiId: place.amapPoiId,
            notes: place.notes,
            transitDetails: place.transitDetails,
          })),
        });
      }
    }

    await tx.message.create({
      data: {
        senderId: source.userId,
        receiverId: userId,
        type: "share_guide",
        content: JSON.stringify({
          tripId: trip.id,
          sourceTripId: source.id,
          title: source.title,
          destination: source.destination,
          days: source.days,
        }),
        isRead: true,
      },
    });

    return trip;
  });

  return NextResponse.json(
    { ok: true, tripId: copy.id, title: copy.title },
    { status: 201 },
  );
}
