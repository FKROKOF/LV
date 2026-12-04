import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type TripStateClient = Prisma.TransactionClient | PrismaClient;

/** Trip.status 是访问状态的唯一真源，同步兼容数据库中的派生字段。 */
export async function syncTripVisitState(
  tripId: string,
  db: TripStateClient = prisma,
) {
  const trip = await db.trip.findUnique({
    where: { id: tripId },
    select: { status: true, isVisited: true },
  });
  if (!trip) return null;

  const isVisited = trip.status === "completed";
  if (trip.isVisited !== isVisited) {
    await db.trip.update({
      where: { id: tripId },
      data: { isVisited },
    });
  }

  return isVisited;
}
