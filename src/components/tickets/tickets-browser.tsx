"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Download,
  Loader2,
  Pencil,
  Search,
  Share2,
  Ticket,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PassportBook } from "@/components/tickets/passport-book";
import { TicketCarousel } from "@/components/tickets/ticket-carousel";
import { useGenerateTicketImage } from "@/hooks/use-generate-ticket-image";
import type {
  PassportCity,
  PassportProfile,
  TicketView,
} from "@/components/tickets/types";

type FilterKey = "all" | "recent" | "region";

type TicketMode = "single" | "passport";

const MODE_OPTIONS: { id: TicketMode; label: string; icon: typeof Ticket }[] = [
  { id: "single", label: "单张票根", icon: Ticket },
  { id: "passport", label: "我的护照本", icon: BookOpen },
];

const FILTERS: { id: FilterKey; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "recent", label: "最近旅行" },
  { id: "region", label: "按地区" },
];

/** 去掉「市 / 省 / 自治区」后缀，方便地图入口用行程目的地匹配票根城市 */
function normalizeCityName(value: string) {
  return value
    .trim()
    .replace(/(特别行政区|自治区|省|市)$/, "")
    .toLowerCase();
}

/** 按城市名找到对应的票根：先精确匹配，再做去后缀的宽松匹配 */
function matchCityTicket(tickets: TicketView[], city?: string) {
  const query = city?.trim();
  if (!query) return null;

  const exact = tickets.find((ticket) => ticket.cityName === query);
  if (exact) return exact;

  const target = normalizeCityName(query);
  if (!target) return null;

  return (
    tickets.find((ticket) => normalizeCityName(ticket.cityName) === target) ??
    tickets.find((ticket) => {
      const name = normalizeCityName(ticket.cityName);
      return Boolean(name) && (name.includes(target) || target.includes(name));
    }) ??
    null
  );
}

function RoundAction({
  icon: Icon,
  label,
  onClick,
  busy = false,
  disabled = false,
}: {
  icon: typeof Pencil;
  label: string;
  onClick: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "group flex flex-col items-center gap-1.5",
        disabled && "opacity-60",
      )}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border/70 bg-card text-foreground shadow-[0_10px_24px_-18px_rgba(15,23,42,0.55)] transition-all duration-250 group-hover:-translate-y-0.5 group-hover:border-primary/30 group-hover:text-primary group-active:scale-95">
        {busy ? (
          <Loader2 className="h-[18px] w-[18px] animate-spin" />
        ) : (
          <Icon className="h-[18px] w-[18px]" />
        )}
      </span>
      <span className="text-[11px] text-muted-foreground">{label}</span>
    </button>
  );
}

export function TicketsBrowser({
  tickets,
  initialCity,
  passport,
  passportCities,
}: {
  tickets: TicketView[];
  /** 从地图 InfoWindow 跳转时带过来的城市，用于直接定位对应票根 */
  initialCity?: string;
  passport: PassportProfile;
  passportCities: PassportCity[];
}) {
  const router = useRouter();
  const initialTicket = useMemo(
    () => matchCityTicket(tickets, initialCity),
    [tickets, initialCity],
  );
  const [keyword, setKeyword] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [mode, setMode] = useState<TicketMode>("single");
  const [activeId, setActiveId] = useState(
    initialTicket?.id ?? tickets[0]?.id ?? "",
  );
  const cardNodes = useRef(new Map<string, HTMLElement>());
  const passportRef = useRef<HTMLDivElement>(null);
  const { generating, saveImage, shareImage } = useGenerateTicketImage();
  const [pendingAction, setPendingAction] = useState<
    "save" | "share" | "passport" | null
  >(null);

  const filtered = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    const list = tickets.filter((ticket) => {
      if (!query) return true;
      return [ticket.cityName, ticket.cityPinyin, ticket.region, ticket.country]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });

    if (filter === "region") {
      return [...list].sort(
        (a, b) =>
          a.region.localeCompare(b.region) ||
          b.lastVisitDate.localeCompare(a.lastVisitDate),
      );
    }
    if (filter === "recent") {
      return [...list].sort((a, b) =>
        b.lastVisitDate.localeCompare(a.lastVisitDate),
      );
    }
    return list;
  }, [tickets, keyword, filter]);

  const activeTicket =
    filtered.find((ticket) => ticket.id === activeId) ?? filtered[0] ?? null;

  function openEdit() {
    router.push(
      activeTicket
        ? `/tickets/edit?city=${encodeURIComponent(activeTicket.cityName)}`
        : "/tickets/edit",
    );
  }

  function activeCardNode() {
    return activeTicket ? cardNodes.current.get(activeTicket.id) ?? null : null;
  }

  function ticketFileName() {
    const slug = (activeTicket?.cityPinyin ?? "city-ticket")
      .toLowerCase()
      .replace(/\s+/g, "-");
    return `bovue-${slug}.png`;
  }

  async function handleSaveImage() {
    if (!activeTicket) return;
    setPendingAction("save");
    try {
      await saveImage(
        activeCardNode(),
        ticketFileName(),
        `${activeTicket.cityName} 城市票根`,
      );
    } finally {
      setPendingAction(null);
    }
  }

  async function handleShare() {
    if (!activeTicket) return;
    setPendingAction("share");
    try {
      await shareImage(
        activeCardNode(),
        ticketFileName(),
        `${activeTicket.cityName} 城市票根`,
      );
    } finally {
      setPendingAction(null);
    }
  }

  async function handleSavePassport() {
    setPendingAction("passport");
    try {
      await saveImage(passportRef.current, "bovue-passport.png", "我的旅行护照");
    } finally {
      setPendingAction(null);
    }
  }

  // 护照集章墙 → 单张票根；仅有行程没有票根时退回行程详情
  function openStamp(city: PassportCity) {
    if (city.ticketId) {
      setKeyword("");
      setFilter("all");
      setActiveId(city.ticketId);
      setMode("single");
      return;
    }
    if (city.tripId) router.push(`/trips/${city.tripId}`);
  }

  return (
    <div className="w-full">
      <div className="relative flex w-full max-w-xs rounded-full border border-border/60 bg-secondary/70 p-1">
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/2)] rounded-full bg-card shadow-[0_6px_16px_-10px_rgba(15,23,42,0.45)] transition-transform duration-300 ease-out",
            mode === "passport" && "translate-x-full",
          )}
        />
        {MODE_OPTIONS.map((option) => {
          const Icon = option.icon;
          const active = mode === option.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setMode(option.id)}
              aria-pressed={active}
              className={cn(
                "relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs font-medium transition-colors duration-250",
                active
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="搜索城市、拼音或地区"
          aria-label="搜索票根"
          className="h-11 rounded-full border-border/70 bg-card/80 pl-10"
        />
      </div>

      <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={cn("chip shrink-0", filter === item.id && "chip-active")}
          >
            {item.label}
          </button>
        ))}
      </div>

      {filtered.length > 0 ? (
        mode === "single" ? (
          <>
            <div className="mt-4">
              <TicketCarousel
                tickets={filtered}
                initialId={initialTicket?.id ?? activeId}
                onActiveChange={(ticket) => setActiveId(ticket.id)}
                onCardMount={(id, node) => {
                  if (node) {
                    cardNodes.current.set(id, node);
                  } else {
                    cardNodes.current.delete(id);
                  }
                }}
              />
            </div>

            <div className="mt-5 flex items-start justify-center gap-8">
              <RoundAction icon={Pencil} label="编辑" onClick={openEdit} />
              <RoundAction
                icon={Download}
                label="保存图片"
                busy={pendingAction === "save"}
                disabled={generating}
                onClick={() => void handleSaveImage()}
              />
              <RoundAction
                icon={Share2}
                label="分享"
                busy={pendingAction === "share"}
                disabled={generating}
                onClick={() => void handleShare()}
              />
            </div>

            <p className="mt-5 text-center text-[11px] tracking-[0.08em] text-muted-foreground/75">
              共 {filtered.length} 张票根 · 左右滑动切换城市
            </p>
          </>
        ) : (
          <>
            <div ref={passportRef} className="mt-4">
              <PassportBook
                profile={passport}
                cities={passportCities}
                onSelectCity={openStamp}
              />
            </div>

            <div className="mt-4 flex justify-center">
              <Button
                type="button"
                onClick={() => void handleSavePassport()}
                disabled={generating}
                className="btn-coral h-11 gap-2 rounded-full px-6 text-sm font-medium"
              >
                {pendingAction === "passport" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                生成护照长图
              </Button>
            </div>

            <p className="mt-3 text-center text-[11px] tracking-[0.08em] text-muted-foreground/75">
              {filtered.length} 个城市已盖章 · 点击印章查看单张票根
            </p>
          </>
        )
      ) : (
        <div className="mx-auto mt-8 flex max-w-sm flex-col items-center gap-3 rounded-3xl border border-dashed border-border/70 bg-card/60 px-6 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
            <Ticket className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-medium">还没有找到匹配的票根</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              换个关键词，或切到「地图视图」完成一次打卡，回来就能收票根了
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setKeyword("");
              setFilter("all");
            }}
          >
            清除筛选
          </Button>
        </div>
      )}
    </div>
  );
}
