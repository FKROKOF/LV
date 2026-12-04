import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { FootprintTimeline } from "@/components/footprints/footprint-timeline";

export default async function FootprintTimelinePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const [checkIns, trips] = await Promise.all([
    prisma.checkIn.findMany({
      where: { userId: session.user.id },
      orderBy: { visitDate: "desc" },
      select: {
        id: true,
        tripId: true,
        placeName: true,
        province: true,
        city: true,
        country: true,
        visitDate: true,
        notes: true,
        trip: {
          select: {
            title: true,
            destination: true,
            startDate: true,
            endDate: true,
          },
        },
      },
    }),
    prisma.trip.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, destination: true },
    }),
  ]);

  const items = checkIns.map((item) => ({
    id: item.id,
    tripId: item.tripId,
    placeName: item.placeName,
    province: item.province,
    city: item.city ?? item.trip.destination,
    country: item.country || "中国",
    visitDate: item.visitDate.toISOString(),
    notes: item.notes,
    tripTitle: item.trip.title,
    tripDestination: item.trip.destination,
    tripStart: item.trip.startDate?.toISOString() ?? null,
    tripEnd: item.trip.endDate?.toISOString() ?? null,
  }));

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <FootprintTimeline items={items} trips={trips} />
    </div>
  );
}
