"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { differenceInCalendarDays, format } from "date-fns";
import { zhCN } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import {
  CalendarDays,
  Check,
  Loader2,
  Minus,
  Plus,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { PlaceAutocomplete } from "@/components/trip/place-autocomplete";
import {
  HotelPlaceInput,
  type HotelPlace,
} from "@/components/trip/hotel-place-input";
import {
  PREFERENCE_OPTIONS,
  PREFERENCE_STORAGE_KEY,
  isPreferenceId,
  parsePreferences,
} from "@/lib/preferences";
import {
  BUDGET_OPTIONS,
  HOTEL_NEED_OPTIONS,
  TIME_SLOT_OPTIONS,
  TRANSPORT_PREFERENCE_OPTIONS,
  TRAVEL_KEYWORD_GROUPS,
  TRAVEL_PACE_OPTIONS,
  type BudgetValue,
  type HotelNeed,
  type TransportPreference,
  type TravelPace,
} from "@/lib/constants";
import { TRIP_DAY_MAX, TRIP_DAY_MIN } from "@/config/trip-rules";
import { cn } from "@/lib/utils";

const PROGRESS_STEPS = [
  "正在解析目的地与偏好…",
  "正在规划每日动线与交通…",
  "正在平衡预算与旅行节奏…",
  "正在生成 3 套差异化方案…",
];

const QUICK_DAYS = [1, 3, 5, 7, TRIP_DAY_MAX];
const BUDGET_MIN = 1000;
const BUDGET_MAX = 50000;
const BUDGET_STEP = 500;

function budgetTier(amount: number): BudgetValue {
  if (amount < 3000) return "economy";
  if (amount < 12000) return "comfort";
  return "luxury";
}

function Counter({
  label,
  hint,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (next: number) => void;
}) {
  return (
    <div className="rounded-xl border p-3.5">
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      <div className="mt-3 flex items-center justify-between">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          aria-label={`减少${label}`}
          disabled={disabled || value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
        >
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <span className="text-xl font-semibold tabular-nums">{value}</span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8"
          aria-label={`增加${label}`}
          disabled={disabled || value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function ChoiceCard({
  label,
  hint,
  active,
  disabled,
  onClick,
}: {
  label: string;
  hint: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "relative rounded-xl border p-3 text-left transition-all",
        active
          ? "border-primary bg-primary/5 shadow-sm"
          : "bg-card hover:border-primary/40 hover:shadow-sm",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      {active ? (
        <span className="absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="h-2.5 w-2.5" />
        </span>
      ) : null}
      <span className="block pr-5 text-sm font-medium">{label}</span>
      <span className="mt-0.5 block text-xs text-muted-foreground">
        {hint}
      </span>
    </button>
  );
}

export function CreateTripForm() {
  const router = useRouter();
  const [origin, setOrigin] = useState<string[]>([]);
  const [destinations, setDestinations] = useState<string[]>([]);
  // 联想框里选中门店 / 景区时记下它属于哪个城市，提交时一起存进行程，
  // 否则足迹地图只能靠名字猜省份，门店名一个都猜不出来。
  const [destinationCities, setDestinationCities] = useState<
    Record<string, string>
  >({});
  const [range, setRange] = useState<DateRange | undefined>();
  const [days, setDays] = useState(3);
  const [budgetAmount, setBudgetAmount] = useState(5000);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [preferences, setPreferences] = useState<string[]>([]);
  const [customRequirements, setCustomRequirements] = useState("");
  const [arrivalTimeSlot, setArrivalTimeSlot] = useState<string | null>(null);
  const [departureTimeSlot, setDepartureTimeSlot] = useState<string | null>(
    null,
  );
  const [arrivalExactTime, setArrivalExactTime] = useState("");
  const [departureExactTime, setDepartureExactTime] = useState("");
  const [hotelNeed, setHotelNeed] = useState<HotelNeed>("need_recommend");
  const [hotelPlace, setHotelPlace] = useState<HotelPlace | null>(null);
  const [travelKeywords, setTravelKeywords] = useState<string[]>([]);
  const [travelPace, setTravelPace] = useState<TravelPace>("moderate");
  const [transportPreference, setTransportPreference] =
    useState<TransportPreference>("ai_recommend");
  const [loading, setLoading] = useState(false);
  const [progressIndex, setProgressIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // 本地缓存先预填，账号偏好返回后覆盖并同步缓存
  useEffect(() => {
    const applyPreferences = (ids: string[]) => {
      const labels = ids
        .map((id) => PREFERENCE_OPTIONS.find((option) => option.id === id)?.label)
        .filter((label): label is string => Boolean(label));
      setPreferences(labels);
    };

    try {
      applyPreferences(
        parsePreferences(window.localStorage.getItem(PREFERENCE_STORAGE_KEY)),
      );
    } catch {
      // 本地缓存不可用时按空选择处理
    }

    let active = true;
    async function syncAccountPreferences() {
      try {
        const response = await fetch("/api/user/settings");
        const data = (await response.json().catch(() => null)) as {
          preferences?: unknown;
        } | null;
        const ids: unknown = data?.preferences;
        if (!response.ok || !active || !Array.isArray(ids)) return;

        const accountPreferences = Array.from(
          new Set(ids.filter(isPreferenceId)),
        );
        applyPreferences(accountPreferences);
        try {
          window.localStorage.setItem(
            PREFERENCE_STORAGE_KEY,
            JSON.stringify(accountPreferences),
          );
        } catch {
          // 账号偏好已生效，本地缓存不可用时静默降级
        }
      } catch {
        // 请求失败时保留本地缓存预填
      }
    }

    void syncAccountPreferences();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!loading) {
      setProgressIndex(0);
      return;
    }
    const timer = setInterval(() => {
      setProgressIndex((index) => Math.min(index + 1, PROGRESS_STEPS.length - 1));
    }, 1500);
    return () => clearInterval(timer);
  }, [loading]);

  const tier = budgetTier(budgetAmount);
  const tierMeta = BUDGET_OPTIONS.find((option) => option.value === tier);

  const hasRange = Boolean(range?.from && range?.to);
  const durationDays =
    range?.from && range?.to
      ? differenceInCalendarDays(range.to, range.from) + 1
      : days;
  const durationNights = Math.max(0, durationDays - 1);

  function toggleKeyword(keyword: string) {
    setTravelKeywords((current) =>
      current.includes(keyword)
        ? current.filter((item) => item !== keyword)
        : [...current, keyword],
    );
  }

  function togglePreference(label: string) {
    setPreferences((current) =>
      current.includes(label)
        ? current.filter((item) => item !== label)
        : [...current, label],
    );
  }

  function handleRangeSelect(next?: DateRange) {
    if (next?.from && next?.to) {
      const span = differenceInCalendarDays(next.to, next.from) + 1;
      if (span > TRIP_DAY_MAX) {
        toast.error(`日期范围不能超过 ${TRIP_DAY_MAX} 天`);
        return;
      }
      setRange(next);
      setDays(Math.max(TRIP_DAY_MIN, span));
      return;
    }
    setRange(next);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    if (destinations.length === 0) {
      setError("请至少添加一个目的地");
      toast.error("请至少添加一个目的地");
      return;
    }
    if (!range?.from || !range?.to) {
      setError("请选择完整的出行日期范围");
      toast.error("请选择完整的出行日期范围");
      return;
    }

    setLoading(true);
    setError(null);

    const payload = {
      origin: origin[0] ?? "",
      destination: destinations[0],
      destinations,
      // 只带当前还在列表里的目的地，删掉的 chip 不要留着城市
      destinationCities: Object.fromEntries(
        destinations
          .filter((name) => destinationCities[name])
          .map((name) => [name, destinationCities[name]]),
      ),
      days,
      budget: tier,
      budgetAmount,
      startDate: range.from.toISOString(),
      endDate: range.to.toISOString(),
      durationDays,
      durationNights,
      arrivalTimeSlot: arrivalTimeSlot ?? undefined,
      departureTimeSlot: departureTimeSlot ?? undefined,
      arrivalExactTime: arrivalExactTime || undefined,
      departureExactTime: departureExactTime || undefined,
      hotelNeed,
      hotelDetails:
        hotelNeed === "already_booked" ? hotelPlace?.name : undefined,
      hotelAddress:
        hotelNeed === "already_booked"
          ? (hotelPlace?.address ?? undefined)
          : undefined,
      hotelLat:
        hotelNeed === "already_booked"
          ? (hotelPlace?.lat ?? undefined)
          : undefined,
      hotelLng:
        hotelNeed === "already_booked"
          ? (hotelPlace?.lng ?? undefined)
          : undefined,
      travelKeywords,
      travelPace,
      transportPreference,
      adults,
      children,
      preferences,
      customRequirements: customRequirements.trim(),
    };

    try {
      const response = await fetch("/api/trips/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });


      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const message = data?.error ?? "生成失败，请稍后重试";
        setError(message);
        toast.error(message);
        return;
      }

      if (data.mode === "background") {
        toast.success("已开始生成，正在为你规划 3 套方案…");
        router.push(`/trips/${data.tripId}/variants`);
        return;
      }

      if (data.notice) toast.info(data.notice);
      if (data.retried) toast.warning("AI 返回格式异常，已自动重试并修正");
      toast.success("3 套方案已生成，选一套继续");
      router.push(`/trips/${data.tripId}/variants`);
    } catch {
      const message = "网络异常，请检查连接后重试";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardContent className="p-5 sm:p-7">
        <form className="space-y-7" onSubmit={handleSubmit}>
          {/* 出发地与目的地 */}
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2.5">
              <Label htmlFor="origin">出发地</Label>
              <PlaceAutocomplete
                id="origin"
                value={origin}
                onChange={setOrigin}
                placeholder="例如：上海"
                max={1}
                disabled={loading}
              />
            </div>
            <div className="space-y-2.5">
              <Label htmlFor="destination">目的地</Label>
              <PlaceAutocomplete
                id="destination"
                value={destinations}
                onChange={setDestinations}
                onPick={(pick) => {
                  if (!pick.city) return;
                  setDestinationCities((prev) => ({
                    ...prev,
                    [pick.name]: pick.city as string,
                  }));
                }}
                placeholder="例如：杭州"
                max={5}
                disabled={loading}
              />
            </div>
          </div>
          <p className="-mt-4 text-xs text-muted-foreground">
            目的地支持添加多个城市，输入时会自动联想高德地点，按回车也可直接添加
          </p>

          {/* 出行日期 */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <Label>出行日期</Label>
              <span className="text-xs text-muted-foreground">
                选择后自动匹配天数
              </span>
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={loading}
                  className={cn(
                    "h-11 w-full justify-start px-3 text-left font-normal",
                    !range?.from && "text-muted-foreground",
                  )}
                >
                  <CalendarDays className="h-4 w-4" />
                  {range?.from
                    ? range.to
                      ? `${format(range.from, "yyyy/MM/dd")} - ${format(range.to, "yyyy/MM/dd")}`
                      : `${format(range.from, "yyyy/MM/dd")} 起`
                    : "请选择出行日期范围"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="range"
                  selected={range}
                  onSelect={handleRangeSelect}
                  numberOfMonths={1}
                  locale={zhCN}
                  defaultMonth={range?.from}
                  disabled={{ before: new Date() }}
                />
              </PopoverContent>
            </Popover>

            {/* 自动计算的旅行时长 */}
            <div className="rounded-xl border border-dashed border-border/80 bg-muted/40 px-4 py-3">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">旅行时长</span>
                <span
                  className={cn(
                    "tabular-nums",
                    hasRange ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {hasRange
                    ? `${durationDays} 天 · ${durationNights} 晚`
                    : "选择日期后自动计算"}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                由出发与返程日期自动计算，不可手动修改
              </p>
            </div>
          </div>

          {/* 抵达与返程时段 */}
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-3">
              <Label>抵达时段</Label>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="抵达时段">
                {TIME_SLOT_OPTIONS.map((slot) => {
                  const active = arrivalTimeSlot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={loading}
                      onClick={() =>
                        setArrivalTimeSlot(active ? null : slot)
                      }
                      className={cn(
                        "rounded-full border px-2 py-1.5 text-xs transition-all",
                        active
                          ? "border-primary bg-primary/10 font-medium text-primary shadow-sm"
                          : "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                        loading && "cursor-not-allowed opacity-60",
                      )}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="arrival-exact-time"
                  className="text-xs font-normal text-muted-foreground"
                >
                  具体时间（选填）
                </Label>
                <Input
                  id="arrival-exact-time"
                  type="time"
                  value={arrivalExactTime}
                  onChange={(event) => setArrivalExactTime(event.target.value)}
                  disabled={loading}
                  className="h-10"
                />
              </div>
            </div>

            <div className="space-y-3">
              <Label>返程时段</Label>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="返程时段">
                {TIME_SLOT_OPTIONS.map((slot) => {
                  const active = departureTimeSlot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={loading}
                      onClick={() =>
                        setDepartureTimeSlot(active ? null : slot)
                      }
                      className={cn(
                        "rounded-full border px-2 py-1.5 text-xs transition-all",
                        active
                          ? "border-primary bg-primary/10 font-medium text-primary shadow-sm"
                          : "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                        loading && "cursor-not-allowed opacity-60",
                      )}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="departure-exact-time"
                  className="text-xs font-normal text-muted-foreground"
                >
                  具体时间（选填）
                </Label>
                <Input
                  id="departure-exact-time"
                  type="time"
                  value={departureExactTime}
                  onChange={(event) => setDepartureExactTime(event.target.value)}
                  disabled={loading}
                  className="h-10"
                />
              </div>
            </div>
          </div>

          {/* 酒店需求 */}
          <div className="space-y-3">
            <Label>住宿安排</Label>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="住宿安排">
              {HOTEL_NEED_OPTIONS.map((option) => (
                <ChoiceCard
                  key={option.value}
                  label={option.label}
                  hint={option.hint}
                  active={hotelNeed === option.value}
                  disabled={loading}
                  onClick={() => setHotelNeed(option.value)}
                />
              ))}
            </div>
            <div
              className={cn(
                "grid grid-cols-1 transition-all duration-300 ease-out",
                hotelNeed === "already_booked"
                  ? "grid-rows-[1fr] opacity-100"
                  : "grid-rows-[0fr] opacity-0",
              )}
            >
              <div
                className={cn(
                  "min-w-0",
                  hotelNeed === "already_booked"
                    ? "overflow-visible"
                    : "overflow-hidden",
                )}
              >
                <div className="min-w-0 space-y-2 rounded-xl border bg-muted/20 p-3">
                  <Label
                    htmlFor="hotel-details"
                    className="text-xs font-normal text-muted-foreground"
                  >
                    已确定的酒店名称或住宿区域（选填）
                  </Label>
                  {hotelNeed === "already_booked" ? (
                    <HotelPlaceInput
                      id="hotel-details"
                      value={hotelPlace}
                      onChange={setHotelPlace}
                      city={destinations[0]}
                      placeholder="搜索酒店，例如：如家酒店 / 解放碑"
                      disabled={loading}
                    />
                  ) : null}
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    从联想结果中选择后会自动解析为精确地址与经纬度
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 旅行关键词 */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <Label>旅行关键词（可多选）</Label>
              <span className="text-xs text-muted-foreground">
                已选 {travelKeywords.length} 项
              </span>
            </div>
            <div className="space-y-3">
              {TRAVEL_KEYWORD_GROUPS.map((group) => (
                <div key={group.title} className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    {group.title}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {group.options.map((keyword) => {
                      const active = travelKeywords.includes(keyword);
                      return (
                        <button
                          key={keyword}
                          type="button"
                          aria-pressed={active}
                          disabled={loading}
                          onClick={() => toggleKeyword(keyword)}
                          className={cn(
                            "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-all",
                            active
                              ? "border-primary bg-primary/10 font-medium text-primary shadow-sm"
                              : "bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                            loading && "cursor-not-allowed opacity-60",
                          )}
                        >
                          {active ? <Check className="h-3 w-3" /> : null}
                          {keyword}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 旅行节奏与交通偏好 */}
          <div className="space-y-5">
            <div className="space-y-3">
              <Label>旅行节奏</Label>
              <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="旅行节奏">
                {TRAVEL_PACE_OPTIONS.map((option) => (
                  <ChoiceCard
                    key={option.value}
                    label={option.label}
                    hint={option.hint}
                    active={travelPace === option.value}
                    disabled={loading}
                    onClick={() => setTravelPace(option.value)}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <Label>交通偏好</Label>
              <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="交通偏好">
                {TRANSPORT_PREFERENCE_OPTIONS.map((option) => (
                  <ChoiceCard
                    key={option.value}
                    label={option.label}
                    hint={option.hint}
                    active={transportPreference === option.value}
                    disabled={loading}
                    onClick={() => setTransportPreference(option.value)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* 同行人数 */}
          <div className="space-y-2.5">
            <Label>同行人数</Label>
            <div className="grid grid-cols-2 gap-3">
              <Counter
                label="成人"
                hint="12 岁及以上"
                value={adults}
                min={1}
                max={9}
                disabled={loading}
                onChange={setAdults}
              />
              <Counter
                label="儿童"
                hint="2-11 岁"
                value={children}
                min={0}
                max={9}
                disabled={loading}
                onChange={setChildren}
              />
            </div>
          </div>

          {/* 行程天数 */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <Label>行程天数</Label>
              <span className="text-xs text-muted-foreground">
                {hasRange
                  ? "由日期区间计算"
                  : `${TRIP_DAY_MIN}–${TRIP_DAY_MAX} 天`}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {QUICK_DAYS.map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant={days === value ? "default" : "outline"}
                  size="sm"
                  className="rounded-full px-4"
                  disabled={loading || hasRange}
                  onClick={() => setDays(value)}
                >
                  {value} 天
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-4 pt-1">
              <Slider
                value={[days]}
                min={TRIP_DAY_MIN}
                max={TRIP_DAY_MAX}
                step={1}
                disabled={loading || hasRange}
                onValueChange={([value]) => setDays(value)}
                aria-label="行程天数"
              />
              <span className="w-16 shrink-0 text-right text-lg font-bold tabular-nums">
                {days} 天
              </span>
            </div>
          </div>

          {/* 预算 */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <Label>预算档位</Label>
              <span className="text-xl font-bold tabular-nums">
                ¥{budgetAmount.toLocaleString("zh-CN")}
              </span>
            </div>
            <Slider
              value={[budgetAmount]}
              min={BUDGET_MIN}
              max={BUDGET_MAX}
              step={BUDGET_STEP}
              disabled={loading}
              onValueChange={([value]) => setBudgetAmount(value)}
              aria-label="预算金额"
            />
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>¥1,000</span>
              <span>
                {tierMeta?.label ?? ""} · {tierMeta?.hint ?? ""}
              </span>
              <span>¥50,000</span>
            </div>
          </div>

          {/* 旅行偏好 */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <Label>旅行偏好（可多选）</Label>
              <span className="text-xs text-muted-foreground">
                已选 {preferences.length} 项
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {PREFERENCE_OPTIONS.map((option) => {
                const active = preferences.includes(option.label);
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => togglePreference(option.label)}
                    disabled={loading}
                    aria-pressed={active}
                    className={cn(
                      "relative flex flex-col items-start gap-2 rounded-xl border p-3.5 text-left transition-all",
                      active
                        ? "border-primary bg-primary/5 shadow-sm"
                        : "bg-card hover:border-primary/40 hover:shadow-sm",
                    )}
                  >
                    {active ? (
                      <span className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-3 w-3" />
                      </span>
                    ) : null}
                    <span
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg",
                        active
                          ? "bg-primary/10 text-primary"
                          : "bg-secondary text-muted-foreground",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-sm font-medium">{option.label}</span>
                    <span className="text-xs text-muted-foreground">
                      {option.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 自定义要求 */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="custom-requirements">自定义要求（选填）</Label>
              <span className="text-xs tabular-nums text-muted-foreground">
                {customRequirements.length}/200
              </span>
            </div>
            <Textarea
              id="custom-requirements"
              value={customRequirements}
              onChange={(event) =>
                setCustomRequirements(event.target.value.slice(0, 200))
              }
              placeholder="例如：必须住在西湖附近、必须去灵隐寺求签、预算虽然够但不想太累、需要安排特色美食等..."
              rows={4}
              maxLength={200}
              disabled={loading}
            />
          </div>

          {error ? (
            <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          {/* 底部操作 */}
          {loading ? (
            <div className="rounded-xl border bg-muted/40 p-4">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                {PROGRESS_STEPS[progressIndex]}
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-primary/10">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-700"
                  style={{
                    width: `${((progressIndex + 1) / PROGRESS_STEPS.length) * 100}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                通常需要 5–20 秒，请不要关闭页面
              </p>
            </div>
          ) : (
            <div className="space-y-2 border-t pt-6">
              <Button type="submit" size="lg" className="h-12 w-full text-base">
                <Sparkles className="h-5 w-5" />
                一键生成
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                AI 会生成 3 套差异化方案，可随时切换对比
              </p>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
