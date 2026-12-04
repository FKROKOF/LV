"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Loader2, MapPin, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type HotelPlace = {
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
};

type Suggestion = {
  id: string;
  name: string;
  address: string;
  city: string | null;
};

/**
 * 酒店搜索输入：与目的地输入一致的联想体验，
 * 选中建议后调用高德解析出精确地址与经纬度。
 */
export function HotelPlaceInput({
  id,
  value,
  onChange,
  city,
  placeholder,
  disabled,
}: {
  id?: string;
  value: HotelPlace | null;
  onChange: (next: HotelPlace | null) => void;
  city?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const blurTimer = useRef<number | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    const keyword = text.trim();
    if (!keyword) {
      setItems([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: keyword });
        if (city) params.set("city", city);
        const response = await fetch(
          `/api/amap/suggest?${params.toString()}`,
          { cache: "no-store" },
        );
        if (!response.ok) throw new Error("suggest failed");
        const data = (await response.json()) as { items?: Suggestion[] };
        if (cancelled) return;
        setItems(data.items ?? []);
        setUnavailable(false);
      } catch {
        if (cancelled) return;
        setItems([]);
        setUnavailable(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [city, text]);

  async function resolve(rawName: string, fallbackAddress?: string) {
    const name = rawName.trim().slice(0, 60);
    if (!name || disabled) return;

    if (blurTimer.current) window.clearTimeout(blurTimer.current);
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    setResolving(true);
    setOpen(false);
    setItems([]);
    setText("");

    try {
      const params = new URLSearchParams({ name });
      if (city) params.set("city", city);
      const response = await fetch(`/api/amap/poi?${params.toString()}`, {
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as {
        lat?: unknown;
        lng?: unknown;
        address?: unknown;
      } | null;

      if (requestRef.current !== requestId) return;

      if (
        response.ok &&
        typeof data?.lat === "number" &&
        typeof data?.lng === "number"
      ) {
        onChange({
          name,
          address:
            typeof data.address === "string"
              ? data.address
              : (fallbackAddress ?? null),
          lat: data.lat,
          lng: data.lng,
        });
      } else {
        onChange({
          name,
          address: fallbackAddress ?? null,
          lat: null,
          lng: null,
        });
      }
    } catch {
      if (requestRef.current === requestId) {
        onChange({
          name,
          address: fallbackAddress ?? null,
          lat: null,
          lng: null,
        });
      }
    } finally {
      if (requestRef.current === requestId) setResolving(false);
    }
  }

  if (value) {
    return (
      <div className="rounded-xl border border-primary/40 bg-primary/5 p-3">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <MapPin className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 truncate text-sm font-medium">
              {value.name}
              {value.lat !== null && value.lng !== null ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-[hsl(var(--mint))]" />
              ) : null}
            </p>
            {value.address ? (
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                {value.address}
              </p>
            ) : null}
            {value.lat !== null && value.lng !== null ? (
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                经纬度 {value.lng.toFixed(6)}, {value.lat.toFixed(6)}
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-amber-600">
                未获取到精确坐标，建议重新搜索选择
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="重新选择酒店"
            disabled={disabled || resolving}
            onClick={() => {
              onChange(null);
              setText(value.name);
            }}
            className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          value={text}
          disabled={disabled || resolving}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(event) => {
            setText(event.target.value.slice(0, 60));
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => setOpen(false), 150);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              const keyword = text.trim();
              if (!keyword) return;
              const exact = items.find((item) => item.name === keyword);
              void resolve(keyword, exact?.address);
            }
          }}
          className={cn("h-10 pl-9", resolving && "pr-9")}
        />
        {resolving ? (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-primary" />
        ) : null}
      </div>

      {open && text.trim() ? (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-lg border bg-popover shadow-lg">
          {loading ? (
            <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              正在搜索酒店…
            </div>
          ) : items.length > 0 ? (
            <ul className="max-h-60 overflow-y-auto">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => void resolve(item.name, item.address)}
                    className="flex w-full items-start gap-2 px-3 py-2.5 text-left transition-colors hover:bg-secondary"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{item.name}</span>
                      {item.address ? (
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          {item.address}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-2.5 text-xs text-muted-foreground">
              {unavailable
                ? "联想暂不可用，按回车尝试解析"
                : "没有匹配结果，按回车尝试解析"}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
