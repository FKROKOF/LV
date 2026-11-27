import { amapGet, type RouteMode } from "./server";
import type { LegDetail, LegOption, LegStep } from "./leg-types";

/**
 * 相邻两地点之间的交通详情。
 * 由高德路径规划接口解析而来，按出行方式缓存到 Place.transitDetails。
 */

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function point(lng: number, lat: number) {
  return `${lng},${lat}`;
}

type TransitResponse = {
  route?: {
    transits?: {
      cost?: string;
      duration?: string;
      distance?: string;
      walking_distance?: string;
      segments?: {
        walking?: {
          distance?: string;
          duration?: string;
          steps?: { instruction?: string; polyline?: string }[];
        };
        bus?: {
          buslines?: {
            name?: string;
            type?: string;
            distance?: string;
            duration?: string;
            via_num?: string;
            polyline?: string;
            departure_stop?: { name?: string };
            arrival_stop?: { name?: string };
            end_stop?: { name?: string };
          }[];
        };
        railway?: {
          name?: string;
          distance?: string;
          duration?: string;
          via_num?: string;
          via_stops?: unknown[];
          departure_stop?: { name?: string };
          arrival_stop?: { name?: string };
        };
      }[];
    }[];
  };
};

type DrivingResponse = {
  route?: {
    taxi_cost?: string;
    paths?: {
      distance?: string;
      duration?: string;
      traffic_lights?: string;
      tolls?: string;
      steps?: {
        instruction?: string;
        road?: string;
        distance?: string;
        duration?: string;
        polyline?: string;
      }[];
    }[];
  };
};

type WalkingResponse = {
  route?: {
    paths?: {
      distance?: string;
      duration?: string;
      steps?: {
        instruction?: string;
        road?: string;
        distance?: string;
        duration?: string;
        polyline?: string;
      }[];
    }[];
  };
};

function pickLabeledOptions(options: LegOption[]): LegOption[] {
  if (options.length <= 1) return options;
  const picks: { index: number; label: string }[] = [{ index: 0, label: "推荐" }];
  const leastWalking = options.reduce(
    (best, item, index) =>
      item.walkingDistance < options[best].walkingDistance ? index : best,
    0,
  );
  if (leastWalking !== 0) picks.push({ index: leastWalking, label: "少步行" });
  const leastTransfers = options.reduce(
    (best, item, index) =>
      item.transferCount < options[best].transferCount ? index : best,
    0,
  );
  if (!picks.some((item) => item.index === leastTransfers)) {
    picks.push({ index: leastTransfers, label: "少换乘" });
  }
  return picks.map(({ index, label }) => ({
    ...options[index],
    id: `${options[index].id}-${label}`,
    label,
  }));
}

async function planTransit(
  origin: { lng: number; lat: number },
  destination: { lng: number; lat: number },
  city?: string,
): Promise<LegOption[]> {
  const data = (await amapGet("/v3/direction/transit/integrated", {
    origin: point(origin.lng, origin.lat),
    destination: point(destination.lng, destination.lat),
    city: city || "全国",
    cityd: city || "全国",
    extensions: "all",
  })) as unknown as TransitResponse;

  const options = (data.route?.transits ?? []).map<LegOption>((transit, index) => {
    const steps: LegStep[] = [];
    let walkingDistance = 0;
    let rides = 0;

    for (const segment of transit.segments ?? []) {
      if (segment.walking) {
        const distance = num(segment.walking.distance);
        walkingDistance += distance;
        steps.push({
          type: "walk",
          instruction: text(segment.walking.steps?.[0]?.instruction) ?? "步行",
          lineName: null,
          direction: null,
          fromStop: null,
          toStop: null,
          stopCount: null,
          distance,
          duration: num(segment.walking.duration),
          polyline: null,
        });
      }

      const line = segment.bus?.buslines?.[0];
      if (line) {
        rides += 1;
        const name = text(line.name) ?? "公交";
        const isSubway =
          /地铁|号线|轻轨/.test(name) || Boolean(line.type?.includes("地铁"));
        steps.push({
          type: isSubway ? "subway" : "bus",
          instruction: `${name} → ${text(line.arrival_stop?.name) ?? "终点站"}`,
          lineName: name,
          direction: text(line.end_stop?.name),
          fromStop: text(line.departure_stop?.name),
          toStop: text(line.arrival_stop?.name),
          stopCount: num(line.via_num) || null,
          distance: num(line.distance),
          duration: num(line.duration),
          polyline: text(line.polyline),
        });
      }

      // 高德会为每段都带一个空的 railway 占位对象，只有真正含车次信息时才当作铁路段
      if (
        segment.railway &&
        (text(segment.railway.name) || (segment.railway.via_stops?.length ?? 0) > 0)
      ) {
        rides += 1;
        const name = text(segment.railway.name) ?? "铁路";
        steps.push({
          type: "railway",
          instruction: `${name} → ${text(segment.railway.arrival_stop?.name) ?? "终点站"}`,
          lineName: name,
          direction: text(segment.railway.arrival_stop?.name),
          fromStop: text(segment.railway.departure_stop?.name),
          toStop: text(segment.railway.arrival_stop?.name),
          stopCount: num(segment.railway.via_num) || null,
          distance: num(segment.railway.distance),
          duration: num(segment.railway.duration),
          polyline: null,
        });
      }
    }

    return {
      id: `transit-${index}`,
      label: index === 0 ? "推荐" : `方案 ${index + 1}`,
      distance: num(transit.distance),
      duration: num(transit.duration),
      cost: num(transit.cost),
      walkingDistance,
      transferCount: rides,
      steps,
    };
  });

  return pickLabeledOptions(options);
}

async function planDriving(
  origin: { lng: number; lat: number },
  destination: { lng: number; lat: number },
): Promise<LegOption[]> {
  const data = (await amapGet("/v3/direction/driving", {
    origin: point(origin.lng, origin.lat),
    destination: point(destination.lng, destination.lat),
    extensions: "all",
  })) as unknown as DrivingResponse;

  const taxiCost = num(data.route?.taxi_cost) || undefined;

  return (data.route?.paths ?? []).map<LegOption>((path, index) => ({
    id: `driving-${index}`,
    label: index === 0 ? "推荐" : `备选 ${index + 1}`,
    distance: num(path.distance),
    duration: num(path.duration),
    cost: 0,
    walkingDistance: 0,
    transferCount: 0,
    trafficLights: num(path.traffic_lights),
    tolls: num(path.tolls),
    taxiCost,
    steps: (path.steps ?? []).map((step) => ({
      type: "drive",
      instruction: text(step.instruction) ?? "继续行驶",
      lineName: text(step.road),
      direction: null,
      fromStop: null,
      toStop: null,
      stopCount: null,
      distance: num(step.distance),
      duration: num(step.duration),
      polyline: text(step.polyline),
    })),
  }));
}

async function planWalking(
  origin: { lng: number; lat: number },
  destination: { lng: number; lat: number },
): Promise<LegOption[]> {
  const data = (await amapGet("/v3/direction/walking", {
    origin: point(origin.lng, origin.lat),
    destination: point(destination.lng, destination.lat),
  })) as unknown as WalkingResponse;

  return (data.route?.paths ?? []).map<LegOption>((path, index) => ({
    id: `walking-${index}`,
    label: index === 0 ? "推荐" : `备选 ${index + 1}`,
    distance: num(path.distance),
    duration: num(path.duration),
    cost: 0,
    walkingDistance: num(path.distance),
    transferCount: 0,
    steps: (path.steps ?? []).map((step) => ({
      type: "walk",
      instruction: text(step.instruction) ?? "步行",
      lineName: text(step.road),
      direction: null,
      fromStop: null,
      toStop: null,
      stopCount: null,
      distance: num(step.distance),
      duration: num(step.duration),
      polyline: text(step.polyline),
    })),
  }));
}

export async function planLegDetail(
  mode: RouteMode,
  origin: { lng: number; lat: number },
  destination: { lng: number; lat: number },
  city?: string,
): Promise<LegDetail> {
  const options =
    mode === "transit"
      ? await planTransit(origin, destination, city)
      : mode === "driving"
        ? await planDriving(origin, destination)
        : await planWalking(origin, destination);

  return {
    mode,
    updatedAt: new Date().toISOString(),
    options,
  };
}
