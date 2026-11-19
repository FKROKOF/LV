"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BusFront,
  BedDouble,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Footprints,
  Landmark,
  Car,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Route as RouteIcon,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { revalidateFootprintViews } from "@/app/actions";
import { AmapMap, type MapPlace } from "@/components/map/amap-map";
import {
  CheckInDialog,
  type CheckInValues,
} from "@/components/footprints/check-in-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  PlaceDialog,
  type PlaceDialogEditing,
} from "@/components/trip/place-dialog";
import type { DayPlan, PlaceCategory } from "@/lib/ai/schema";
import { formatDistance, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

export type TripDetailPlace = {
  id: string;
  dayIndex: number;
  sortOrder: number;
  name: string;
  category: string;
  notes: string | null;
  lat: number | null;
  lng: number | null;
  address: string | null;
};

export type TripDetailCheckIn = {
  id: string;
  placeName: string;
  notes: string;
  visitDate: string;
  photos: string[];
};

function toDateInputValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

type RouteMode = "walking" | "driving" | "transit";

type DayRoute = {
  dayIndex: number;
  mode: RouteMode;
  distance: number;
  duration: number;
  points: [number, number][];
};

const CATEGORY_META: Record<
  string,
  { label: string; icon: typeof Landmark; className: string }
> = {
  attraction: {
    label: "景点",
    icon: Landmark,
    className: "bg-[hsl(var(--sky)/0.12)] text-[hsl(var(--sky))]",
  },
  food: {
    label: "餐饮",
    icon: UtensilsCrossed,
    className: "bg-[hsl(var(--coral)/0.13)] text-[hsl(var(--coral))]",
  },
  transport: {
    label: "交通",
    icon: BusFront,
    className: "bg-[hsl(var(--mint)/0.13)] text-[hsl(var(--mint))]",
  },
  hotel: {
    label: "住宿",
    icon: BedDouble,
    className: "bg-primary/10 text-primary",
  },
};

const MODE_OPTIONS: { value: RouteMode; label: string; icon: typeof Footprints }[] = [
  { value: "walking", label: "步行", icon: Footprints },
  { value: "driving", label: "驾车", icon: Car },
  { value: "transit", label: "公交", icon: BusFront },
];

export function TripDetail({
  tripId,
  tripTitle,
  tripStatus,
  startDate,
  destination,
  dayPlans,
  places,
  checkIns,
}: {
  tripId: string;
  tripTitle: string;
  tripStatus: string;
  startDate: string | null;
  destination: string;
  dayPlans: DayPlan[];
  places: TripDetailPlace[];
  checkIns: TripDetailCheckIn[];
}) {
  const router = useRouter();
  const [completed, setCompleted] = useState(tripStatus === "completed");
  const [completePending, setCompletePending] = useState(false);
  const [checkInEditing, setCheckInEditing] = useState<CheckInValues | null>(null);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [placeDialog, setPlaceDialog] = useState<
    | { mode: "create"; dayIndex: number }
    | { mode: "edit"; dayIndex: number; editing: PlaceDialogEditing }
    | null
  >(null);
  const [deletingPlace, setDeletingPlace] = useState<{
    id: string;
    name: string;
    dayIndex: number;
  } | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [located, setLocated] = useState<
    Record<string, { lat: number; lng: number; address?: string | null }>
  >({});
  const [activePlaceId, setActivePlaceId] = useState<string | null>(null);
  const [locatingId, setLocatingId] = useState<string | null>(null);
  const [mode, setMode] = useState<RouteMode>("walking");
  const [route, setRoute] = useState<DayRoute | null>(null);
  const [routeLoadingDay, setRouteLoadingDay] = useState<number | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [amapNotice, setAmapNotice] = useState<string | null>(null);
  const [mapOpen, setMapOpen] = useState(true);
  const [center, setCenter] = useState<{ lng: number; lat: number } | null>(null);
  const mapPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCompleted(tripStatus === "completed");
  }, [tripStatus]);

  // 定位目的地中心点，仅用于地图初始视野
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/amap/poi?name=${encodeURIComponent(destination)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled && data?.lat && data?.lng) {
          setCenter({ lng: data.lng, lat: data.lat });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [destination]);

  const placeByKey = useMemo(() => {
    const map = new Map<string, TripDetailPlace>();
    places.forEach((place) => {
      map.set(`${place.dayIndex}-${place.sortOrder}`, place);
    });
    return map;
  }, [places]);

  const checkInByPlace = useMemo(() => {
    const map = new Map<string, TripDetailCheckIn>();
    checkIns.forEach((item) => {
      map.set(item.placeName, item);
    });
    return map;
  }, [checkIns]);

  const markers = useMemo<MapPlace[]>(() => {
    return places.flatMap((place) => {
      const coords =
        located[place.id] ??
        (typeof place.lat === "number" && typeof place.lng === "number"
          ? { lat: place.lat, lng: place.lng, address: place.address }
          : null);
      if (!coords) return [];
      return [
        {
          id: place.id,
          name: place.name,
          lat: coords.lat,
          lng: coords.lng,
          address: coords.address ?? place.address,
          notes: place.notes,
          category: place.category,
        },
      ];
    });
  }, [places, located]);

  const tripOptions = useMemo(
    () => [{ id: tripId, title: tripTitle, destination }],
    [tripId, tripTitle, destination],
  );

  function dayVisitDate(dayIndex: number) {
    const date = startDate ? new Date(startDate) : new Date();
    if (startDate) date.setDate(date.getDate() + (dayIndex - 1));
    return toDateInputValue(date);
  }

  function openCheckIn(
    block: DayPlan["timeBlocks"][number],
    dayIndex: number,
    place?: TripDetailPlace,
  ) {
    const existing = checkInByPlace.get(block.placeName);
    const coords =
      place && typeof place.lat === "number" && typeof place.lng === "number"
        ? { lat: place.lat, lng: place.lng }
        : null;

    setCheckInEditing({
      tripId,
      placeName: block.placeName,
      ...(existing
        ? {
            id: existing.id,
            visitDate: existing.visitDate,
            notes: existing.notes,
            photos: existing.photos,
          }
        : {
            visitDate: dayVisitDate(dayIndex),
            notes: "",
            photos: [],
            ...(coords ?? {}),
          }),
    });
    setCheckInOpen(true);
  }

  const fallbackPlaces = useMemo(
    () =>
      places.map((place) => ({
        name: place.name,
        address: located[place.id]?.address ?? place.address,
      })),
    [places, located],
  );

  async function handleLocate(place: TripDetailPlace) {
    if (locatingId) return;

    const existing =
      located[place.id] ??
      (typeof place.lat === "number" && typeof place.lng === "number"
        ? { lat: place.lat, lng: place.lng }
        : null);

    if (existing) {
      setActivePlaceId(place.id);
      setMapOpen(true);
      return;
    }

    setLocatingId(place.id);
    try {
      const response = await fetch("/api/places/locate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          placeId: place.id,
          name: place.name,
          city: destination,
        }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        if (data?.code === "AMAP_NOT_CONFIGURED") {
          setAmapNotice(data.error);
          toast.info("地图服务未配置，暂无法定位");
        } else {
          toast.error(data?.error ?? "定位失败，请稍后重试");
        }
        return;
      }

      setLocated((current) => ({
        ...current,
        [place.id]: {
          lat: data.lat,
          lng: data.lng,
          address: data.address ?? null,
        },
      }));
      setActivePlaceId(place.id);
      setMapOpen(true);
      toast.success(`已定位：${data.name}`);
    } catch {
      toast.error("网络异常，请稍后重试");
    } finally {
      setLocatingId(null);
    }
  }

  async function loadRoute(dayIndex: number, options?: { silent?: boolean }) {
    if (routeLoadingDay) return;
    setRouteLoadingDay(dayIndex);
    setRouteError(null);

    try {
      const response = await fetch(`/api/trips/${tripId}/route`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dayIndex, mode }),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const message = data?.error ?? "路线规划失败，请稍后重试";
        setRouteError(message);
        if (data?.code === "AMAP_NOT_CONFIGURED") setAmapNotice(message);
        toast.error(message);
        return;
      }

      setRoute({
        dayIndex: data.dayIndex,
        mode: data.mode,
        distance: data.distance,
        duration: data.duration,
        points: data.points,
      });
      if (!options?.silent) {
        setMapOpen(true);
        mapPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        toast.success(`Day ${dayIndex} 路线已生成`);
      }
    } catch {
      toast.error("网络异常，请稍后重试");
    } finally {
      setRouteLoadingDay(null);
    }
  }

  /** 手动地点增删改后：刷新服务端数据；若地图正在展示当天路线则静默重取 */
  function handlePlaceSaved(dayIndex: number) {
    router.refresh();
    if (route?.dayIndex === dayIndex) {
      void loadRoute(dayIndex, { silent: true });
    }
  }

  async function handleDeletePlace() {
    if (!deletingPlace || deletePending) return;
    setDeletePending(true);
    const dayIndex = deletingPlace.dayIndex;

    try {
      const response = await fetch(
        `/api/trips/${tripId}/places/${deletingPlace.id}`,
        { method: "DELETE" },
      );
      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        throw new Error(data?.error ?? "删除失败，请稍后重试");
      }

      toast.success("地点已删除");
      setDeletingPlace(null);
      handlePlaceSaved(dayIndex);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败，请稍后重试");
    } finally {
      setDeletePending(false);
    }
  }

  async function handleCompleteTrip() {
    if (completed || completePending) return;
    setCompletePending(true);

    try {
      const response = await fetch(`/api/trips/${tripId}/complete`, {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        alreadyCompleted?: boolean;
        created?: number;
        skipped?: number;
        unresolved?: string[];
      } | null;

      if (!response.ok) {
        throw new Error(data?.error ?? "完成行程失败，请稍后重试");
      }

      setCompleted(true);
      await revalidateFootprintViews();
      router.refresh();

      const created = data?.created ?? 0;
      const skipped = data?.skipped ?? 0;
      const unresolved = data?.unresolved ?? [];
      if (data?.alreadyCompleted) {
        toast.info("行程已完成，无需重复同步");
      } else if (unresolved.length > 0) {
        toast.warning(
          `行程已完成，新增 ${created} 个足迹，跳过 ${skipped} 个重复地点`,
          { description: `以下地点未定位，暂未同步：${unresolved.join("、")}` },
        );
      } else {
        toast.success(
          `行程已完成，新增 ${created} 个足迹，跳过 ${skipped} 个重复地点`,
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "完成行程失败，请稍后重试",
      );
    } finally {
      setCompletePending(false);
    }
  }

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
      <section className="order-2 space-y-8 lg:order-1">
        {dayPlans.map((day) => (
          <div key={day.dayIndex}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">
                <span className="mr-2 text-sm font-medium text-primary">
                  Day {day.dayIndex}
                </span>
                {day.theme}
              </h2>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setPlaceDialog({ mode: "create", dayIndex: day.dayIndex })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  添加地点
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => loadRoute(day.dayIndex)}
                  disabled={routeLoadingDay !== null}
                >
                  {routeLoadingDay === day.dayIndex ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RouteIcon className="h-3.5 w-3.5" />
                  )}
                  查看当日路线
                </Button>
              </div>
            </div>

            <ol className="relative mt-4 ml-3 space-y-0 border-l pl-6">
              {day.timeBlocks.map((block, index) => {
                const place = placeByKey.get(`${day.dayIndex}-${index}`);
                const meta =
                  CATEGORY_META[block.placeCategory as PlaceCategory] ??
                  CATEGORY_META.attraction;
                const Icon = meta.icon;
                const isLocating = place ? locatingId === place.id : false;
                const checkIn = checkInByPlace.get(block.placeName);

                return (
                  <li key={`${day.dayIndex}-${index}`} className="relative pb-6 last:pb-1">
                    <span
                      className={cn(
                        "absolute -left-[35px] top-0 flex h-6 w-6 items-center justify-center rounded-full border bg-background",
                        meta.className,
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>

                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {block.time}
                          </span>
                          <span>{meta.label}</span>
                          {place ? (
                            <span className="flex items-center gap-1">
                              {block.manual ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPlaceDialog({
                                    mode: "edit",
                                    dayIndex: day.dayIndex,
                                    editing: {
                                      placeId: place.id,
                                      name: block.placeName,
                                      category: block.placeCategory,
                                      time: block.time,
                                      notes: block.notes,
                                    },
                                  })
                                }
                                className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-primary transition-colors hover:bg-primary/10"
                              >
                                <Pencil className="h-3 w-3" />
                                编辑
                              </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() =>
                                  setDeletingPlace({
                                    id: place.id,
                                    name: block.placeName,
                                    dayIndex: day.dayIndex,
                                  })
                                }
                                className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                              >
                                <Trash2 className="h-3 w-3" />
                                删除
                              </button>
                            </span>
                          ) : null}
                        </div>

                        <p className="mt-1 text-sm font-medium leading-relaxed">
                          {block.activity}
                        </p>

                        {place ? (
                          <button
                            type="button"
                            onClick={() => handleLocate(place)}
                            className="mt-1.5 inline-flex items-center gap-1 text-sm text-primary hover:underline"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            {block.placeName}
                            {isLocating ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : null}
                          </button>
                        ) : (
                          <p className="mt-1.5 flex items-center gap-1 text-sm text-muted-foreground">
                            <MapPin className="h-3.5 w-3.5" />
                            {block.placeName}
                          </p>
                        )}

                        {block.transportHint ? (
                          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                            <BusFront className="h-3 w-3 shrink-0" />
                            {block.transportHint}
                          </p>
                        ) : null}

                        {block.notes ? (
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {block.notes}
                          </p>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => openCheckIn(block, day.dayIndex, place)}
                        className={cn(
                          "ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all duration-250 active:scale-[0.97]",
                          checkIn
                            ? "border-[hsl(var(--mint)/0.25)] bg-[hsl(var(--mint)/0.12)] text-[hsl(var(--mint))] hover:bg-[hsl(var(--mint)/0.18)]"
                            : "border-border/80 bg-card text-muted-foreground hover:border-primary/35 hover:text-primary",
                        )}
                        title={checkIn ? "查看或追加照片" : "添加照片 / 打卡"}
                      >
                        {checkIn ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {checkIn.photos.length > 0
                              ? `已传 ${checkIn.photos.length} 张`
                              : "已打卡"}
                          </>
                        ) : (
                          <>
                            <Camera className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">添加照片/打卡</span>
                            <span className="sm:hidden">打卡</span>
                          </>
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </section>

      <aside className="order-1 lg:order-2" ref={mapPanelRef}>
        <div className="space-y-3 lg:sticky lg:top-20">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg border p-0.5">
              {MODE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const isActive = mode === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setMode(option.value)}
                    className={cn(
                      "flex items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent",
                    )}
                  >
                    <Icon className="h-3 w-3" />
                    {option.label}
                  </button>
                );
              })}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="lg:hidden"
              onClick={() => setMapOpen((open) => !open)}
            >
              {mapOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
              {mapOpen ? "收起地图" : "展开地图"}
            </Button>
          </div>

          <div
            className={cn(
              "h-[340px] lg:h-[calc(100vh-11rem)]",
              mapOpen ? "block" : "hidden lg:block",
            )}
          >
            <AmapMap
              places={markers}
              activePlaceId={activePlaceId}
              route={route}
              center={center}
              destination={destination}
              fallbackPlaces={fallbackPlaces}
            />
          </div>

          {amapNotice ? (
            <Card className="border-amber-200 bg-amber-50/60">
              <CardContent className="p-3 text-xs leading-relaxed text-amber-800">
                {amapNotice}
              </CardContent>
            </Card>
          ) : null}

          {route ? (
            <Card>
              <CardContent className="p-3 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">
                  Day {route.dayIndex} ·{" "}
                  {MODE_OPTIONS.find((option) => option.value === route.mode)?.label}
                </p>
                <p className="mt-1">
                  全程 {formatDistance(route.distance)} · 预计{" "}
                  {formatDuration(route.duration)}
                </p>
              </CardContent>
            </Card>
          ) : routeError ? (
            <p className="px-1 text-xs text-destructive">{routeError}</p>
          ) : (
            <p className="px-1 text-xs text-muted-foreground">
              点击地点名称定位，或点「查看当日路线」绘制路线
            </p>
          )}
        </div>
      </aside>
      </div>

      <div className="mt-8 flex flex-col items-center gap-2 border-t pt-6 text-center">
        <Button
          type="button"
          size="lg"
          className="min-w-40"
          onClick={handleCompleteTrip}
          disabled={completed || completePending}
        >
          {completePending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          {completePending ? "正在同步..." : completed ? "已完成" : "完成行程"}
        </Button>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {completed
            ? "行程已完成，可在旅行足迹中查看打卡、照片与备注"
            : "将当前方案的地点、关联照片与备注批量同步至旅行足迹"}
        </p>
      </div>

      {checkInEditing ? (
        <CheckInDialog
          open={checkInOpen}
          onOpenChange={setCheckInOpen}
          trips={tripOptions}
          lockTripId={tripId}
          enablePhotos
          syncByPlace
          editing={checkInEditing}
          onSaved={() => router.refresh()}
        />
      ) : null}

      {placeDialog ? (
        <PlaceDialog
          open
          onOpenChange={(open) => {
            if (!open) setPlaceDialog(null);
          }}
          tripId={tripId}
          dayIndex={placeDialog.dayIndex}
          dayTheme={
            dayPlans.find((day) => day.dayIndex === placeDialog.dayIndex)?.theme ??
            ""
          }
          mode={placeDialog.mode}
          editing={placeDialog.mode === "edit" ? placeDialog.editing : null}
          blocks={(
            dayPlans.find((day) => day.dayIndex === placeDialog.dayIndex)
              ?.timeBlocks ?? []
          ).map((block) => ({
            time: block.time,
            activity: block.activity,
            placeName: block.placeName,
            category: block.placeCategory,
          }))}
          onSaved={() => handlePlaceSaved(placeDialog.dayIndex)}
        />
      ) : null}

      <Dialog
        open={Boolean(deletingPlace)}
        onOpenChange={(open) => {
          if (!open && !deletePending) setDeletingPlace(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>删除地点</DialogTitle>
            <DialogDescription>
              确认从 Day {deletingPlace?.dayIndex} 删除「{deletingPlace?.name}
              」吗？该地点的打卡记录会作为历史足迹保留。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeletingPlace(null)}
              disabled={deletePending}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeletePlace}
              disabled={deletePending}
            >
              {deletePending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
