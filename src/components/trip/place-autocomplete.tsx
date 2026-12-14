"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";

type Suggestion = {
  id: string;
  name: string;
  address: string;
  city: string | null;
};

export function PlaceAutocomplete({
  id,
  value,
  onChange,
  placeholder,
  max = 5,
  disabled,
  onPick,
}: {
  id?: string;
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  max?: number;
  disabled?: boolean;
  /**
   * 从联想列表里选中某一项时回调，带上高德返回的城市。
   *
   * 选中「LO新世界百货店(东马路店)」这类门店名时，光是这个名字推不出省份，
   * 足迹地图的「出发中」就点亮不出来；城市只有联想结果里有，必须在这里带走。
   */
  onPick?: (pick: Suggestion) => void;
}) {
  const [text, setText] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const blurTimer = useRef<number | null>(null);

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
        const response = await fetch(
          `/api/amap/suggest?q=${encodeURIComponent(keyword)}`,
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
  }, [text]);

  function add(raw: string) {
    const name = raw.trim();
    if (!name) return false;
    if (value.length >= max || value.includes(name)) {
      setText("");
      setOpen(false);
      return false;
    }
    onChange([...value, name]);
    setText("");
    setItems([]);
    setOpen(false);
    return true;
  }

  function remove(name: string) {
    onChange(value.filter((item) => item !== name));
  }

  return (
    <div className="relative">
      <div
        className={cn(
          "flex min-h-11 flex-wrap items-center gap-1.5 rounded-lg border bg-background px-2 py-1.5 shadow-sm transition-shadow focus-within:ring-1 focus-within:ring-ring",
          disabled && "opacity-60",
        )}
      >
        {value.map((name) => (
          <span
            key={name}
            className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
          >
            <MapPin className="h-3 w-3" />
            {name}
            <button
              type="button"
              aria-label={`移除 ${name}`}
              onClick={() => remove(name)}
              disabled={disabled}
              className="rounded-full p-0.5 transition-colors hover:bg-primary/20"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}

        {value.length < max ? (
          <Input
            id={id}
            value={text}
            disabled={disabled}
            placeholder={value.length === 0 ? placeholder : "继续添加"}
            autoComplete="off"
            onChange={(event) => {
              setText(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => {
              blurTimer.current = window.setTimeout(() => setOpen(false), 150);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                if (blurTimer.current) window.clearTimeout(blurTimer.current);
                add(text);
              }
              if (event.key === "Backspace" && !text && value.length > 0) {
                remove(value[value.length - 1]);
              }
            }}
            className="h-8 min-w-[120px] flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        ) : null}
      </div>

      {open && text.trim() && value.length < max ? (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-lg border bg-popover shadow-lg">
          {loading ? (
            <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
              正在搜索地点…
            </div>
          ) : items.length > 0 ? (
            <ul className="max-h-60 overflow-y-auto">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      if (add(item.name)) onPick?.(item);
                    }}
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
                ? "联想暂不可用，按回车直接添加"
                : "没有匹配结果，按回车直接添加"}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
