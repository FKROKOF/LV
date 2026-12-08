"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { CityTicketCard } from "@/components/tickets/city-ticket-card";
import type { TicketView } from "@/components/tickets/types";

/**
 * 票根横向轮播：scroll-snap 居中吸附，左右露出相邻卡片边缘。
 * 只负责滚动与选中态，卡片本身是纯展示组件。
 */
export function TicketCarousel({
  tickets,
  initialId,
  onActiveChange,
  onCardMount,
}: {
  tickets: TicketView[];
  /** 首次挂载时直接定位到的票根（来自地图入口的城市参数） */
  initialId?: string;
  onActiveChange?: (ticket: TicketView) => void;
  /** 暴露卡片 DOM，供导出图片时截取当前票根 */
  onCardMount?: (id: string, node: HTMLElement | null) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const initialAppliedRef = useRef(false);
  const [activeIndex, setActiveIndex] = useState(0);
  /** 滑动过程中临时去掉卡片投影，避免每帧重新栅格化大范围 blur 造成掉帧 */
  const [scrolling, setScrolling] = useState(false);
  const scrollingRef = useRef(false);
  const scrollEndTimer = useRef<number | null>(null);
  const signature = tickets.map((ticket) => ticket.id).join("|");

  const scrollToIndex = useCallback((index: number) => {
    const scroller = scrollerRef.current;
    const child = scroller?.children[index] as HTMLElement | undefined;
    if (!scroller || !child) return;
    scroller.scrollTo({
      left: child.offsetLeft - (scroller.clientWidth - child.clientWidth) / 2,
      behavior: "smooth",
    });
  }, []);

  // 搜索 / 筛选变化后回到第一张；首次挂载时优先定位到 initialId
  // 注意：只跟随列表签名变化。activeId 由滚动回写，若跟着它重跑会把滚动位置重置回第一张
  useEffect(() => {
    if (!initialAppliedRef.current) {
      initialAppliedRef.current = true;
      const index = initialId
        ? tickets.findIndex((ticket) => ticket.id === initialId)
        : -1;
      if (index > 0) {
        setActiveIndex(index);
        requestAnimationFrame(() => scrollToIndex(index));
        return;
      }
    }
    setActiveIndex(0);
    scrollerRef.current?.scrollTo({ left: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const scrollerRect = scroller.getBoundingClientRect();
      const center = scrollerRect.left + scrollerRect.width / 2;
      let best = 0;
      let min = Number.POSITIVE_INFINITY;

      Array.from(scroller.children).forEach((node, index) => {
        const rect = (node as HTMLElement).getBoundingClientRect();
        const distance = Math.abs(rect.left + rect.width / 2 - center);
        if (distance < min) {
          min = distance;
          best = index;
        }
      });

      setActiveIndex((prev) => (prev === best ? prev : best));
    };

    const onScroll = () => {
      if (!scrollingRef.current) {
        scrollingRef.current = true;
        setScrolling(true);
      }
      if (scrollEndTimer.current) window.clearTimeout(scrollEndTimer.current);
      scrollEndTimer.current = window.setTimeout(() => {
        scrollingRef.current = false;
        setScrolling(false);
      }, 140);
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    scroller.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();

    return () => {
      scroller.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      if (scrollEndTimer.current) window.clearTimeout(scrollEndTimer.current);
    };
  }, [signature]);

  useEffect(() => {
    const ticket = tickets[activeIndex];
    if (ticket) onActiveChange?.(ticket);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, signature]);

  return (
    <div>
      <div
        ref={scrollerRef}
        className="ticket-carousel relative flex snap-x snap-mandatory gap-4 overflow-x-auto px-[11vw] pb-1 pt-2 md:px-[calc(50%-170px)]"
      >
        {tickets.map((ticket, index) => {
          const active = index === activeIndex;
          return (
            <button
              key={ticket.id}
              type="button"
              onClick={() => scrollToIndex(index)}
              aria-label={`查看 ${ticket.cityName} 的票根`}
              aria-current={active}
              className={cn(
                "w-[78vw] max-w-[340px] shrink-0 snap-center text-left transition-[transform,opacity] duration-300 ease-out will-change-transform",
                active
                  ? "scale-100 opacity-100"
                  : "scale-[0.92] opacity-55 hover:opacity-80",
              )}
            >
              <div ref={(node) => onCardMount?.(ticket.id, node)}>
                <CityTicketCard ticket={ticket} flat={scrolling} />
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-center gap-1.5">
        {tickets.map((ticket, index) => (
          <button
            key={ticket.id}
            type="button"
            aria-label={`切换到 ${ticket.cityName}`}
            onClick={() => scrollToIndex(index)}
            className={cn(
              "h-1.5 rounded-full transition-all duration-300",
              index === activeIndex
                ? "w-5 bg-primary"
                : "w-1.5 bg-muted-foreground/25 hover:bg-muted-foreground/40",
            )}
          />
        ))}
      </div>
    </div>
  );
}
