"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Loader2,
  MapPinned,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { revalidateFootprintViews } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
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
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { deletePhotoBlobs } from "@/lib/photo-store";
import {
  CheckInDialog,
  type CheckInValues,
  type TripOption,
} from "@/components/footprints/check-in-dialog";

export type TimelineItem = {
  id: string;
  tripId: string;
  placeName: string;
  province: string | null;
  city: string;
  country: string;
  visitDate: string;
  notes: string;
  tripTitle: string;
  tripDestination: string;
  tripStart: string | null;
  tripEnd: string | null;
};

function formatRange(start: string | null, end: string | null) {
  if (!start) return null;
  if (!end || start === end) return formatDate(start);
  return `${formatDate(start)} - ${formatDate(end)}`;
}

export function FootprintTimeline({
  items,
  trips,
}: {
  items: TimelineItem[];
  trips: TripOption[];
}) {
  const router = useRouter();
  const [keyword, setKeyword] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<CheckInValues | null>(null);
  const [deleting, setDeleting] = useState<TimelineItem | null>(null);
  const [deletePending, setDeletePending] = useState(false);

  const groups = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    const filtered = query
      ? items.filter((item) =>
          [
            item.placeName,
            item.tripTitle,
            item.city,
            item.country,
            item.province ?? "",
          ].some((value) => value.toLowerCase().includes(query)),
        )
      : items;

    const byYear = new Map<number, TimelineItem[]>();
    filtered.forEach((item) => {
      const year = new Date(item.visitDate).getFullYear();
      const bucket = byYear.get(year) ?? [];
      bucket.push(item);
      byYear.set(year, bucket);
    });

    return Array.from(byYear, ([year, list]) => ({ year, items: list })).sort(
      (a, b) => b.year - a.year,
    );
  }, [items, keyword]);

  function handleSaved() {
    router.refresh();
  }

  async function handleDelete() {
    if (!deleting || deletePending) return;
    setDeletePending(true);
    try {
      const response = await fetch(`/api/footprints/${deleting.id}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        photoKeys?: string[];
      } | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "删除失败，请稍后重试");
      }
      await deletePhotoBlobs(data?.photoKeys ?? []);
      toast.success("足迹已删除");
      setDeleting(null);
      await revalidateFootprintViews();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败，请稍后重试");
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Timeline</p>
          <h1 className="page-title mt-1.5">旅行时间轴</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            按年份回看每一次出发 · 共 {items.length} 条打卡
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-9 bg-card/80">
            <Link href="/footprints">
              <MapPinned className="h-4 w-4" />
              地图看板
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-9"
            onClick={() => setAddOpen(true)}
            disabled={trips.length === 0}
            title={trips.length === 0 ? "请先在「我的行程」创建一个行程" : undefined}
          >
            <Plus className="h-4 w-4" />
            添加足迹
          </Button>
        </div>
      </div>

      <div className="relative mb-6 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="搜索旅行名 / 城市 / 国家"
          className="pl-9"
        />
      </div>

      {items.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[hsl(var(--sky)/0.12)] text-[hsl(var(--sky))]">
              <MapPinned className="h-6 w-6" />
            </span>
            <div>
              <p className="text-sm font-medium">还没有足迹记录</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {trips.length === 0
                  ? "请先在「我的行程」创建一个行程，再回来打卡"
                  : "添加第一条打卡，让时间轴亮起来"}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => setAddOpen(true)}
              disabled={trips.length === 0}
            >
              <Plus className="h-4 w-4" />
              添加足迹
            </Button>
          </CardContent>
        </Card>
      ) : groups.length === 0 ? (
        <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">
          没有找到匹配「{keyword.trim()}」的足迹
        </p>
      ) : (
        <div className="space-y-8">
          {groups.map((group) => (
            <section key={group.year}>
              <div className="mb-4 flex items-center gap-3">
                <h2 className="text-lg font-semibold tabular-nums">
                  {group.year}
                </h2>
                <span className="text-xs text-muted-foreground">
                  {group.items.length} 次打卡
                </span>
                <span className="h-px flex-1 bg-border" />
              </div>

              <ol className="relative ml-1 space-y-3 border-l border-border pl-5">
                {group.items.map((item) => {
                  const range = formatRange(item.tripStart, item.tripEnd);
                  return (
                    <li key={item.id} className="relative">
                      <span className="absolute -left-[25px] top-5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-4 ring-amber-100" />
                      <Card className="transition-shadow hover:shadow-sm">
                        <CardContent className="p-4">
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="truncate font-medium">
                                  {item.placeName}
                                </h3>
                                <Badge
                                  variant="secondary"
                                  className="rounded-full px-2 py-0 text-[11px] font-normal text-muted-foreground"
                                >
                                  {item.city}
                                </Badge>
                                {item.province && item.province !== item.city ? (
                                  <span className="text-[11px] text-muted-foreground">
                                    {item.province}
                                  </span>
                                ) : null}
                              </div>

                              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <CalendarDays className="h-3.5 w-3.5" />
                                  {formatDate(item.visitDate)}
                                </span>
                                <span aria-hidden>·</span>
                                <span className="truncate">{item.tripTitle}</span>
                                {range ? (
                                  <>
                                    <span aria-hidden>·</span>
                                    <span>行程 {range}</span>
                                  </>
                                ) : null}
                              </p>

                              {item.notes ? (
                                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                                  {item.notes}
                                </p>
                              ) : null}
                            </div>

                            <div className="flex shrink-0 items-center gap-0.5">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-11 w-11 text-muted-foreground sm:h-8 sm:w-8"
                                aria-label={`编辑 ${item.placeName}`}
                                onClick={() =>
                                  setEditing({
                                    id: item.id,
                                    tripId: item.tripId,
                                    placeName: item.placeName,
                                    visitDate: item.visitDate,
                                    notes: item.notes,
                                  })
                                }
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-11 w-11 text-muted-foreground sm:h-8 sm:w-8 hover:text-destructive"
                                aria-label={`删除 ${item.placeName}`}
                                onClick={() => setDeleting(item)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}

      <CheckInDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        trips={trips}
        onSaved={handleSaved}
      />

      <CheckInDialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        trips={trips}
        editing={editing}
        onSaved={handleSaved}
      />

      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open && !deletePending) setDeleting(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>删除这条足迹？</DialogTitle>
            <DialogDescription>
              「{deleting?.placeName}」的打卡记录将被删除，此操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleting(null)}
              disabled={deletePending}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDelete}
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
