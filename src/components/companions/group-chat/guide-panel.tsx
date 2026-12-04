"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type LinkedTrip = { id: string; title: string; destination: string };
type MyTripOption = { id: string; title: string; destination: string };

export function GuidePanel({
  groupId,
  linkedTrip,
  myTrips,
}: {
  groupId: string;
  linkedTrip: LinkedTrip | null;
  myTrips: MyTripOption[];
}) {
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState(linkedTrip);

  async function handleLink() {
    if (!selectedId) {
      toast.info("先选一条行程");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(
        `/api/companions/groups/${groupId}/link-trip`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tripId: selectedId }),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "关联失败");
      setCurrent(data.trip ?? null);
      toast.success("已关联到本群");
      setSelectedId("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "关联失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlink() {
    setBusy(true);
    try {
      const response = await fetch(
        `/api/companions/groups/${groupId}/link-trip`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tripId: null }),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "解绑失败");
      setCurrent(null);
      toast.success("已解绑");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "解绑失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
      {/* 关联卡片 */}
      {current ? (
        <div className="rounded-2xl border border-[hsl(var(--mint))]/25 bg-[hsl(var(--mint))]/10 p-4 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[hsl(var(--mint))]/20 text-[hsl(var(--mint))]">
              <Share2 className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[hsl(var(--mint))]/80">
                群内共享攻略
              </p>
              <p className="mt-1 truncate text-sm font-medium text-foreground">
                {current.title}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {current.destination || "未设置目的地"}
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <Button
              type="button"
              asChild
              size="sm"
              variant="outline"
              className="h-8 rounded-full text-xs"
            >
              <Link href={`/trips/${current.id}`}>
                查看行程
                <ExternalLink className="ml-1 h-3 w-3" />
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 rounded-full text-xs text-muted-foreground hover:text-destructive"
              onClick={handleUnlink}
              disabled={busy}
            >
              解绑
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[hsl(var(--mint))]/16 text-[hsl(var(--mint))]">
            <Share2 className="h-7 w-7" />
          </div>
          <p className="mt-4 text-sm font-medium text-foreground">
            还没有共享攻略
          </p>
          <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-muted-foreground">
            把自己的行程分享到群里，同伴点击即可一键导入
          </p>
        </div>
      )}

      {/* 关联我的行程表单 */}
      <div className="rounded-2xl border border-border/60 bg-card p-4 shadow-[0_12px_30px_-24px_hsl(222_26%_17%/0.45)]">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground/70">
          关联我的行程到本群
        </p>
        <div className="mt-3 flex gap-2">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            disabled={busy}
            className={cn(
              "h-10 flex-1 rounded-xl border border-border/70 bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
              myTrips.length === 0 ? "text-muted-foreground" : "",
            )}
          >
            <option value="">
              {myTrips.length === 0
                ? "还没有自己的行程，先去「我的行程」创建吧"
                : "请选择一条行程…"}
            </option>
            {myTrips.map((trip) => (
              <option key={trip.id} value={trip.id}>
                {trip.title}
                {trip.destination ? ` · ${trip.destination}` : ""}
              </option>
            ))}
          </select>
          <Button
            type="button"
            onClick={handleLink}
            disabled={busy || !selectedId}
            className="h-10 shrink-0 rounded-xl"
          >
            关联
          </Button>
        </div>
      </div>
    </div>
  );
}
