"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  BusFront,
  BedDouble,
  BookOpen,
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
  Navigation,
  Pencil,
  Plus,
  Route as RouteIcon,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { revalidateFootprintViews } from "@/app/actions";
import type { MapPlace } from "@/components/map/amap-map";
import type { CheckInValues } from "@/components/footprints/check-in-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NavProviderButtons } from "@/components/place/nav-provider-buttons";
import type { PlaceDialogEditing } from "@/components/trip/place-dialog";
import { TransitExpandable } from "@/components/trip/transit-expandable";
import { parseLegCache } from "@/lib/amap/leg-types";
import type { DayPlan, PlaceCategory } from "@/lib/ai/schema";
import { formatDistance, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useXhsSearch } from "@/hooks/use-xhs-search";
import { TripChecklist } from "@/components/trip/trip-checklist";
import {
  TripDayStrip,
  getInitialDayNumber,
} from "@/components/trip/trip-overview";
import { TripQuickActions } from "@/components/trip/trip-quick-actions";

/** 弹窗与地图按需加载：首屏只带时间线，用户真正打开时再下载对应 chunk。 */
const PlaceDialog = dynamic(
  () => import("@/components/trip/place-dialog").then((mod) => mod.PlaceDialog),
  { ssr: false },
);

const CheckInDialog = dynamic(
  () =>
    import("@/components/footprints/check-in-dialog").then(
      (mod) => mod.CheckInDialog,
    ),
  { ssr: false },
);

const ShareTripDialog = dynamic(
  () =>
    import("@/components/trip/share-trip-dialog").then(
      (mod) => mod.ShareTripDialog,
    ),
  { ssr: false },
);

const CalendarExportDialog = dynamic(
  () =>
    import("@/components/trip/calendar-export-dialog").then(
      (mod) => mod.CalendarExportDialog,
    ),
  { ssr: false },
);

const AmapMap = dynamic(
  () => import("@/components/map/amap-map").then((mod) => mod.AmapMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center gap-2 rounded-2xl border border-dashed bg-card/60 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        地图加载中…
      </div>
    ),
  },
);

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
  transitDetails?: string | null;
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
  hotelName = null,
}: {
  tripId: string;
  tripTitle: string;
  tripStatus: string;
  startDate: string | null;
  destination: string;
  dayPlans: DayPlan[];
  places: TripDetailPlace[];
  checkIns: TripDetailCheckIn[];
  hotelName?: string | null;
}) {
  const router = useRouter();
  const { search: searchXhs } = useXhsSearch();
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
  const [placeAction, setPlaceAction] = useState<{
    name: string;
    category: string;
    place: TripDetailPlace;
  } | null>(null);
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
  const [mapOpen, setMapOpen] = useState(false);
  const [mapMounted, setMapMounted] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [activeDay, setActiveDay] = useState(() =>
    getInitialDayNumber(startDate, dayPlans.length),
  );
  const [center, setCenter] = useState<{ lng: number; lat: number } | null>(null);
  const mapPanelRef = useRef<HTMLDivElement>(null);
  const mapViewportRef = useRef<HTMLDivElement>(null);

  // 地图进入视口（或用户展开）后才挂载，避免折叠时仍然拉取瓦片
  useEffect(() => {
    if (mapMounted) return;
    const node = mapViewportRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMapMounted(true);
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [mapMounted]);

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

  function handleActionNavigate() {
    if (!placeAction) return;
    const { place } = placeAction;
    setPlaceAction(null);
    void handleLocate(place);
  }

  function handleActionXhs() {
    if (!placeAction) return;
    const { name, category } = placeAction;
    setPlaceAction(null);
    searchXhs({
      city: destination,
      placeName: name,
      category,
    });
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
      // 步行超出范围时服务端会降级为驾车，同步切换出行方式 Tab
      if (data.mode !== mode) {
        setMode(data.mode);
      }
      if (!options?.silent) {
        setMapOpen(true);
        mapPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        if (typeof data.notice === "string" && data.notice) {
          toast.info(data.notice);
        } else {
          toast.success(`Day ${dayIndex} 路线已生成`);
        }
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
      } | null;

      if (!response.ok) {
        throw new Error(data?.error ?? "完成行程失败，请稍后重试");
      }

      setCompleted(true);
      await revalidateFootprintViews();
      router.refresh();

      if (data?.alreadyCompleted) {
        toast.info("行程已完成，无需重复标记");
      } else {
        toast.success("行程已完成，可在拾光中写下你的打卡回忆");
      }
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "完成行程失败，请稍后重试",
      );
    } finally {
      setCompletePending(false);
    }
  }

  const placeActionMeta =
    CATEGORY_META[placeAction?.category ?? "attraction"] ?? CATEGORY_META.attraction;
  const PlaceActionIcon = placeActionMeta.icon;

  /** 外部导航目标：优先用已解析坐标，其次用行程里自带的坐标 */
  const navTarget = placeAction
    ? (() => {
        const resolved = located[placeAction.place.id];
        return {
          name: placeAction.place.name || placeAction.name,
          lat: resolved?.lat ?? placeAction.place.lat,
          lng: resolved?.lng ?? placeAction.place.lng,
          address: resolved?.address ?? placeAction.place.address,
          city: destination,
        };
      })()
    : null;

  const navMode: "walk" | "drive" | "transit" =
    mode === "walking" ? "walk" : mode === "transit" ? "transit" : "drive";

  const dayThemes = dayPlans.map((day) => ({
    dayIndex: day.dayIndex,
    theme: day.theme,
  }));
  const activeDayPlan =
    dayPlans.find((day) => day.dayIndex === activeDay) ?? dayPlans[0] ?? null;

  function scrollToId(id: string) {
    document
      .getElementById(id)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
      <div className="space-y-4">
        <TripDayStrip
          startDate={startDate}
          days={Math.max(dayPlans.length, 1)}
          dayThemes={dayThemes}
          activeDay={activeDayPlan?.dayIndex ?? 1}
          onSelectDay={setActiveDay}
        />
        <TripQuickActions
          tripId={tripId}
          hotelName={hotelName}
          onOpenBudget={() => scrollToId("trip-expenses")}
          onOpenMap={() => {
            setMapOpen(true);
            window.setTimeout(() => {
              mapPanelRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }, 60);
          }}
          onOpenChecklist={() => scrollToId("trip-checklist")}
          onShare={() => setShareOpen(true)}
          onExportCalendar={() => setCalendarOpen(true)}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
      <section className="order-2 space-y-4 lg:order-1">
        {dayPlans
          .filter((day) => day.dayIndex === activeDayPlan?.dayIndex)
          .map((day) => (
            <div
              key={day.dayIndex}
              className="animate-in fade-in-0 slide-in-from-bottom-1 duration-300"
            >
              <div>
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
                const previousPlace =
                  index > 0
                    ? placeByKey.get(`${day.dayIndex}-${index - 1}`)
                    : undefined;
                const cachedLeg =
                  previousPlace && place
                    ? (() => {
                        const cache = parseLegCache(previousPlace.transitDetails);
                        return cache && cache.toPlaceId === place.id
                          ? cache.modes[mode] ?? null
                          : null;
                      })()
                    : null;
                const legKey =
                  previousPlace && place
                    ? [
                        previousPlace.id,
                        place.id,
                        previousPlace.name,
                        previousPlace.lat,
                        previousPlace.lng,
                        place.name,
                        place.lat,
                        place.lng,
                        previousPlace.transitDetails ?? "",
                      ].join("|")
                    : `${day.dayIndex}-${index}-leg`;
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
                            onClick={() =>
                              setPlaceAction({
                                name: block.placeName,
                                category: block.placeCategory,
                                place,
                              })
                            }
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

                        {previousPlace && place ? (
                          <TransitExpandable
                            key={legKey}
                            tripId={tripId}
                            fromPlaceId={previousPlace.id}
                            mode={mode}
                            originName={previousPlace.name}
                            destinationName={block.placeName}
                            fallbackHint={block.transportHint ?? ""}
                            initialDetail={cachedLeg}
                          />
                        ) : block.transportHint ? (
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
            </div>
          ))}

        <section id="trip-checklist" className="scroll-mt-24 pt-2">
          <TripChecklist tripId={tripId} />
        </section>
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
            ref={mapViewportRef}
            className={cn(
              "h-[340px] lg:h-[calc(100vh-11rem)]",
              mapOpen ? "block" : "hidden lg:block",
            )}
          >
            {mapMounted ? (
              <AmapMap
                places={markers}
                activePlaceId={activePlaceId}
                route={route}
                center={center}
                destination={destination}
                fallbackPlaces={fallbackPlaces}
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed bg-card/60 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                地图即将加载…
              </div>
            )}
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
              点击地点名称，可选择地图导航或查看小红书攻略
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
          {completePending ? "处理中..." : completed ? "已完成" : "完成行程"}
        </Button>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {completed
            ? "行程已完成，拾光只保留你主动添加的打卡"
            : "完成行程只更新状态，不会自动生成打卡，回忆需你主动留下"}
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

      {shareOpen ? (
        <ShareTripDialog tripId={tripId} open onOpenChange={setShareOpen} />
      ) : null}

      {calendarOpen ? (
        <CalendarExportDialog
          open
          onOpenChange={setCalendarOpen}
          tripId={tripId}
          tripTitle={tripTitle}
          destination={destination}
          startDate={startDate}
          dayPlans={dayPlans}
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

      <Drawer
        open={Boolean(placeAction)}
        onOpenChange={(open) => {
          if (!open) setPlaceAction(null);
        }}
      >
        <DrawerContent>
          <DrawerHeader className="flex-row items-center gap-3">
            <span
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl",
                placeActionMeta.className,
              )}
            >
              <PlaceActionIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0 text-left">
              <DrawerTitle className="truncate text-base">
                {placeAction?.name ?? ""}
              </DrawerTitle>
              <DrawerDescription className="mt-0.5 text-xs">
                {placeActionMeta.label}
                {placeAction ? ` · Day ${placeAction.place.dayIndex}` : ""}
              </DrawerDescription>
            </div>
          </DrawerHeader>

          <DrawerFooter>
            {navTarget ? (
              <div className="mb-2 space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Navigation className="h-3.5 w-3.5" />
                  用地图 App 导航（无需配置，直接可用）
                </p>
                <NavProviderButtons target={navTarget} mode={navMode} />
              </div>
            ) : null}

            <button
              type="button"
              onClick={handleActionNavigate}
              className="flex items-center gap-3 rounded-2xl border border-border/80 bg-card px-4 py-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 active:scale-[0.99]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Navigation className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">在应用内查看地图</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  打开内置地图查看该地点与当日路线
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={handleActionXhs}
              className="flex items-center gap-3 rounded-2xl border border-border/80 bg-card px-4 py-3 text-left transition-colors hover:border-[hsl(var(--coral)/0.4)] hover:bg-[hsl(var(--coral)/0.06)] active:scale-[0.99]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--coral)/0.12)] text-[hsl(var(--coral))]">
                <BookOpen className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">小红书攻略</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  去小红书看看真实探店与旅行攻略
                </span>
              </span>
            </button>

            <Button
              type="button"
              variant="outline"
              className="mt-1 w-full"
              onClick={() => setPlaceAction(null)}
            >
              取消
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
}
