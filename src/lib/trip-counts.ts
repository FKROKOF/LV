import { effectiveTripStatus, type TripStatus } from "@/lib/constants";

/**
 * 行程状态计数与筛选。
 *
 * 「结束日期已过的计划」在展示上等价于已完成（effectiveTripStatus 会把
 * selected 折算成 completed）。行程列表、看板、足迹三处必须用同一套口径，
 * 否则同一个行程在列表写「出发中」、在地图是橙色、在「已完成」筛选里又
 * 找不到。这里把口径收敛到一处，页面只负责渲染。
 */

export type TripStatusCounts = Record<"all" | TripStatus, number>;

type TripLike = {
  status: string;
  endDate: Date | null;
};

export function countTripsByStatus<T extends TripLike>(
  trips: T[],
): TripStatusCounts {
  const counts: TripStatusCounts = {
    all: trips.length,
    generating: 0,
    pending_selection: 0,
    selected: 0,
    completed: 0,
    failed: 0,
  };

  for (const trip of trips) {
    const effective = effectiveTripStatus(trip.status, trip.endDate);
    if (effective in counts) counts[effective as TripStatus] += 1;
  }

  return counts;
}

export function filterTripsByStatus<T extends TripLike>(
  trips: T[],
  status: string | null | undefined,
): T[] {
  if (!status) return trips;
  return trips.filter(
    (trip) => effectiveTripStatus(trip.status, trip.endDate) === status,
  );
}
