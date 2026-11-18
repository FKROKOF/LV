import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { FootprintDetail } from "@/components/footprints/footprint-detail";

function parsePhotos(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export default async function FootprintDetailPage({
  params,
}: {
  params: { tripId: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const trip = await prisma.trip.findFirst({
    where: { id: params.tripId, userId: session.user.id },
    select: {
      id: true,
      title: true,
      destination: true,
      origin: true,
      days: true,
      startDate: true,
      endDate: true,
      checkIns: {
        orderBy: { visitDate: "desc" },
        select: {
          id: true,
          placeName: true,
          province: true,
          city: true,
          country: true,
          visitDate: true,
          notes: true,
          photos: true,
        },
      },
    },
  });

  if (!trip) notFound();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <FootprintDetail
        trip={{
          id: trip.id,
          title: trip.title,
          destination: trip.destination,
          origin: trip.origin,
          days: trip.days,
          startDate: trip.startDate?.toISOString() ?? null,
          endDate: trip.endDate?.toISOString() ?? null,
          checkIns: trip.checkIns.map((item) => ({
            id: item.id,
            placeName: item.placeName,
            province: item.province,
            city: item.city ?? trip.destination,
            country: item.country,
            visitDate: item.visitDate.toISOString(),
            notes: item.notes,
            photos: parsePhotos(item.photos),
          })),
        }}
      />
    </div>
  );
}
