"use client";

import { useMemo } from "react";
import { getAvatarStyle } from "@/lib/avatars";
import { AvatarFace } from "@/components/ui/avatar-face";
import { cn } from "@/lib/utils";
import type {
  PassportCity,
  PassportProfile,
} from "@/components/tickets/types";

export type StampBadge = "first" | "annual" | "streak";

export type PassportStamp = {
  city: PassportCity;
  /** 盖章角度，由城市名哈希推导，保证每次渲染一致 */
  angle: number;
  ink: string;
  /** YYYY.MM.DD */
  dateLabel: string;
  badges: StampBadge[];
};

const DAY_MS = 86_400_000;
/** 相邻两城首访间隔不超过 7 天，视为同一段连续旅行 */
const STREAK_GAP_DAYS = 7;
const STREAK_MIN_CITIES = 3;
/** 红蓝墨色交替，入境章常见配色 */
const INK_COLORS = ["#c0392b", "#1f5fa8"];

const BADGE_LABELS: Record<StampBadge, string> = {
  first: "首访",
  annual: "年度首站",
  streak: "连续 3 城",
};

function stableHash(value: string) {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function formatStampDate(iso: string) {
  const [year, month, day] = iso.slice(0, 10).split("-");
  return `${year}.${month}.${day}`;
}

/**
 * 由行程城市推导护照印章：
 * - 首访：最早抵达的那座城市
 * - 年度首站：每年的第一座城市
 * - 连续 3 城：首访间隔均在 7 天内的连续行程
 */
export function buildPassportStamps(cities: PassportCity[]): PassportStamp[] {
  const ordered = [...cities].sort((a, b) => a.date.localeCompare(b.date));

  const badgesByKey = new Map<string, StampBadge[]>();
  const addBadge = (key: string, badge: StampBadge) => {
    const list = badgesByKey.get(key) ?? [];
    if (!list.includes(badge)) list.push(badge);
    badgesByKey.set(key, list);
  };

  if (ordered[0]) addBadge(ordered[0].city, "first");

  const seenYears = new Set<string>();
  ordered.forEach((city) => {
    const year = city.date.slice(0, 4);
    if (seenYears.has(year)) return;
    seenYears.add(year);
    addBadge(city.city, "annual");
  });

  let run: PassportCity[] = [];
  const flushRun = () => {
    if (run.length >= STREAK_MIN_CITIES) {
      run.forEach((city) => addBadge(city.city, "streak"));
    }
    run = [];
  };
  ordered.forEach((city) => {
    const previous = run[run.length - 1];
    const gap =
      previous === undefined
        ? Number.POSITIVE_INFINITY
        : new Date(city.date).getTime() - new Date(previous.date).getTime();
    if (previous && gap <= STREAK_GAP_DAYS * DAY_MS) {
      run.push(city);
      return;
    }
    flushRun();
    run = [city];
  });
  flushRun();

  return ordered.map((city, index) => {
    const hash = stableHash(city.city);
    return {
      city,
      angle: ((hash % 11) - 5) * 0.9,
      ink: INK_COLORS[index % INK_COLORS.length],
      dateLabel: formatStampDate(city.date),
      badges: badgesByKey.get(city.city) ?? [],
    };
  });
}

function PassportField({
  label,
  value,
  large = false,
}: {
  label: string;
  value: string;
  large?: boolean;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] uppercase tracking-[0.12em] text-[#5f7290]">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 break-words font-semibold uppercase tracking-[0.04em] text-[#1f2c47]",
          large ? "text-[19px] leading-[1.15]" : "text-[14px] leading-snug",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function StampSeal({
  stamp,
  onSelect,
}: {
  stamp: PassportStamp;
  onSelect: (city: PassportCity) => void;
}) {
  const { city, angle, ink, dateLabel, badges } = stamp;

  return (
    <button
      type="button"
      onClick={() => onSelect(city)}
      aria-label={`查看 ${city.city} 的旅行记录`}
      className="group flex w-full flex-col items-center gap-1.5 py-1"
    >
      <span
        className="relative flex aspect-square w-[82%] items-center justify-center rounded-full opacity-90 mix-blend-multiply transition-transform duration-300 ease-out group-hover:scale-[1.05] group-active:scale-95"
        style={{ transform: `rotate(${angle}deg)`, color: ink }}
      >
        <span className="absolute inset-0 rounded-full border-[2.5px] border-current" />
        <span className="absolute inset-[7px] rounded-full border border-dotted border-current opacity-70" />

        <span className="relative flex flex-col items-center leading-none">
          <span className="max-w-[72%] truncate font-serif text-[17px] font-bold tracking-[0.06em]">
            {city.city}
          </span>
          <span className="mt-1.5 text-[9px] tracking-[0.1em] opacity-85">
            {dateLabel}
          </span>
        </span>
      </span>

      {badges.length > 0 ? (
        <span className="text-[9px] font-medium tracking-[0.08em] text-[#a4761f]">
          {badges.map((badge) => BADGE_LABELS[badge]).join(" · ")}
        </span>
      ) : null}
    </button>
  );
}

/**
 * 护照本：深蓝封面 + 米色内页，证件信息取自行程创建数据。
 * 与单张票根并存：这里只做集章墙的宏观展示，点击印章回到单张票根。
 */
export function PassportBook({
  profile,
  cities,
  onSelectCity,
}: {
  profile: PassportProfile;
  cities: PassportCity[];
  onSelectCity: (city: PassportCity) => void;
}) {
  const stamps = useMemo(() => buildPassportStamps(cities), [cities]);
  const avatar = getAvatarStyle(profile.avatarStyle);

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="rounded-[30px] bg-[#1d2b46] p-[10px] shadow-[0_30px_70px_-40px_rgba(29,43,70,0.85)]">
        <div className="relative overflow-hidden rounded-[21px] bg-[#f7f1e1] px-6 py-7 text-[#1f2c47] sm:px-8">
          <div
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              backgroundImage:
                "radial-gradient(rgba(31,44,71,0.10) 1px, transparent 1px)",
              backgroundSize: "12px 12px",
            }}
            aria-hidden
          />

          <div className="relative">
            <h2 className="font-serif text-[22px] font-bold uppercase leading-none tracking-[0.04em] sm:text-[26px]">
              Travel Passport
            </h2>
            <div className="mt-2.5 h-[3px] w-full bg-[#1f2c47]" />

            <div className="mt-5 flex gap-4">
              <div
                className={cn(
                  "flex h-[118px] w-[94px] shrink-0 items-center justify-center rounded-[6px] border border-[#c9c2ad] text-4xl shadow-[inset_0_1px_8px_rgba(31,44,71,0.12)]",
                  avatar.gradient,
                )}
              >
                <AvatarFace avatar={avatar} />
              </div>

              <div className="min-w-0 flex-1 space-y-3.5">
                <PassportField label="Name / 姓名" value={profile.name} large />
                <PassportField
                  label="Passport No. / 护照号"
                  value={profile.passportNo}
                />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4">
              <PassportField
                label="Date of Issue / 签发"
                value={profile.issueDate}
              />
              <PassportField
                label="Valid Until / 有效期"
                value={profile.validUntil}
              />
              <PassportField
                label="Hometown / 出发地"
                value={profile.hometown}
              />
              <PassportField
                label="Total Trips / 旅行次数"
                value={String(profile.totalTrips)}
              />
            </div>

            <p className="mt-4 text-[11px] italic leading-relaxed text-[#5f7290]">
              This is your personal travel passport for Bovue.
            </p>

            <div className="my-5 h-px w-full bg-[#c9c2ad]" />

            <div className="flex items-baseline justify-between">
              <h3 className="font-serif text-[18px] font-bold uppercase tracking-[0.03em] sm:text-[20px]">
                Stamps / 旅行印记
              </h3>
              <span className="text-[10px] tracking-[0.14em] text-[#5f7290]">
                {stamps.length} 枚
              </span>
            </div>
            <div className="mt-2 h-[2px] w-full bg-[#1f2c47]" />

            {stamps.length > 0 ? (
              <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3">
                {stamps.map((stamp) => (
                  <StampSeal
                    key={stamp.city.city}
                    stamp={stamp}
                    onSelect={onSelectCity}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-6 text-center text-xs text-[#5f7290]">
                护照还是空白的，去完成一次打卡吧
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
