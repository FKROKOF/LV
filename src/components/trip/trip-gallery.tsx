"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Car,
  ChevronRight,
  Loader2,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plane,
  Route,
  TrainFront,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getTripDisplayStatus } from "@/lib/constants";
import { resolveDestinationCover } from "@/lib/cover-resolve";
import { formatDate } from "@/lib/format";
import { deletePhotoBlobs, getPhotoBlob } from "@/lib/photo-store";
import { cn } from "@/lib/utils";

export type GalleryTrip = {
  id: string;
  title: string;
  destination: string;
  days: number;
  status: string;
  distance: number;
  transportMode: string;
  startDate: string | null;
  endDate: string | null;
  stationCount: number;
  photoCount: number;
  coverKey: string | null;
};

const TRANSPORT_META: Record<string, { label: string; icon: typeof Plane }> = {
  plane: { label: "飞机", icon: Plane },
  train: { label: "高铁 / 火车", icon: TrainFront },
  car: { label: "自驾", icon: Car },
};

const ACTION_WIDTH = 128;

const GRADIENTS = [
  "trip-gradient-a",
  "trip-gradient-b",
  "trip-gradient-c",
  "trip-gradient-d",
] as const;

function pickGradient(id: string) {
  const seed = id.charCodeAt(id.length - 1) + id.charCodeAt(0);
  return GRADIENTS[seed % GRADIENTS.length];
}

function useCoverUrl(key: string | null) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!key) {
      setUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;

    getPhotoBlob(key)
      .then((blob) => {
        if (active && blob) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [key]);

  return url;
}

function TripGalleryCard({ trip }: { trip: GalleryTrip }) {
  const router = useRouter();
  const coverUrl = useCoverUrl(trip.coverKey);
  const cityCoverSrc = resolveDestinationCover(trip.destination);
  const [cityCoverFailed, setCityCoverFailed] = useState(false);
  const hasCityCover = Boolean(cityCoverSrc) && !cityCoverFailed;
  const hasImageCover = hasCityCover || Boolean(coverUrl);
  const status = getTripDisplayStatus(trip.status, trip.endDate);
  const transport = TRANSPORT_META[trip.transportMode];
  const TransportIcon = transport?.icon;
  const gradient = pickGradient(trip.id);

  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  const dragRef = useRef<{ x: number; y: number; base: number } | null>(null);

  const [form, setForm] = useState({
    title: trip.title,
    destination: trip.destination,
    startDate: trip.startDate?.slice(0, 10) ?? "",
    endDate: trip.endDate?.slice(0, 10) ?? "",
    transportMode: trip.transportMode,
    distance: String(trip.distance || ""),
  });

  function openEdit() {
    setForm({
      title: trip.title,
      destination: trip.destination,
      startDate: trip.startDate?.slice(0, 10) ?? "",
      endDate: trip.endDate?.slice(0, 10) ?? "",
      transportMode: trip.transportMode,
      distance: trip.distance ? String(trip.distance) : "",
    });
    setEditing(true);
  }

  async function save() {
    if (!form.title.trim() || !form.destination.trim()) {
      toast.error("请填写旅行名称与城市");
      return;
    }
    setPending(true);
    try {
      const response = await fetch(`/api/trips/${trip.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title,
          destination: form.destination,
          startDate: form.startDate || undefined,
          endDate: form.endDate || undefined,
          transportMode: form.transportMode,
          distance: form.distance === "" ? 0 : Number(form.distance),
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!response.ok) throw new Error(data?.error ?? "保存失败");
      toast.success("行程已更新");
      setEditing(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setPending(true);
    try {
      const response = await fetch(`/api/trips/${trip.id}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => null)) as {
        photoKeys?: string[];
      } | null;
      if (!response.ok) throw new Error("delete failed");
      await deletePhotoBlobs(data?.photoKeys ?? []);
      toast.success("行程已删除");
      setDeleting(false);
      router.refresh();
    } catch {
      toast.error("删除失败，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  function onTouchStart(event: React.TouchEvent) {
    const touch = event.touches[0];
    dragRef.current = { x: touch.clientX, y: touch.clientY, base: offset };
    setDragging(true);
  }

  function onTouchMove(event: React.TouchEvent) {
    const drag = dragRef.current;
    if (!drag) return;
    const touch = event.touches[0];
    const dx = touch.clientX - drag.x;
    const dy = touch.clientY - drag.y;
    if (Math.abs(dx) < Math.abs(dy)) return;
    setOffset(Math.min(0, Math.max(-ACTION_WIDTH, drag.base + dx)));
  }

  function onTouchEnd() {
    dragRef.current = null;
    setDragging(false);
    setOffset(offset <= -ACTION_WIDTH / 2 ? -ACTION_WIDTH : 0);
  }

  return (
    <div
      className="group relative overflow-hidden rounded-[20px]"
      onContextMenu={(event) => {
        event.preventDefault();
        setMenuOpen(true);
      }}
    >
      <div className="absolute inset-y-0 right-0 flex w-32">
        <button
          type="button"
          onClick={() => {
            setOffset(0);
            openEdit();
          }}
          className="flex flex-1 flex-col items-center justify-center gap-1 bg-primary text-xs font-medium text-primary-foreground transition-colors duration-250 hover:bg-primary/90"
        >
          <Pencil className="h-4 w-4" />
          编辑
        </button>
        <button
          type="button"
          onClick={() => {
            setOffset(0);
            setDeleting(true);
          }}
          className="flex flex-1 flex-col items-center justify-center gap-1 bg-[hsl(var(--coral))] text-xs font-medium text-white transition-colors duration-250 hover:bg-[hsl(var(--coral)/0.9)]"
        >
          <Trash2 className="h-4 w-4" />
          删除
        </button>
      </div>

      <div
        className="relative bg-background transition-transform duration-200"
        style={{
          transform: `translateX(${offset}px)`,
          touchAction: "pan-y",
          transition: dragging ? "none" : undefined,
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        <Link
          href={`/trips/${trip.id}`}
          onClick={(event) => {
            if (offset !== 0) {
              event.preventDefault();
              setOffset(0);
            }
          }}
          className="block"
        >
          <Card className="overflow-hidden transition-all duration-300 group-hover:-translate-y-1 group-hover:border-primary/30 group-hover:shadow-card-hover">
            <div
              className={cn(
                "relative h-40 w-full overflow-hidden",
                hasImageCover ? "bg-secondary" : gradient,
              )}
            >
              {hasCityCover ? (
                <Image
                  src={cityCoverSrc as string}
                  alt={`${trip.destination}城市地标风景`}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  onError={() => setCityCoverFailed(true)}
                />
              ) : coverUrl ? (
                <img
                  src={coverUrl}
                  alt={trip.destination}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
              ) : (
                <>
                  <span className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-white/50 blur-2xl" aria-hidden />
                  <span className="pointer-events-none absolute -bottom-10 left-10 h-20 w-20 rounded-full bg-white/40 blur-2xl" aria-hidden />
                  <span className="relative flex h-full items-center justify-center text-4xl font-semibold text-primary/45">
                    {trip.destination.slice(0, 1)}
                  </span>
                </>
              )}
              <div
                className={cn(
                  "absolute inset-0",
                  hasImageCover
                    ? "bg-gradient-to-t from-[#0B1220]/55 via-[#0B1220]/18 to-[#0B1220]/0"
                    : "bg-gradient-to-t from-[#0B1220]/65 via-[#0B1220]/25 to-transparent",
                )}
                aria-hidden
              />
              {hasCityCover ? (
                <span
                  className="pointer-events-none absolute inset-0 flex items-center justify-center text-4xl font-semibold tracking-wide text-white/30 drop-shadow-sm"
                  aria-hidden
                >
                  {trip.destination.slice(0, 1)}
                </span>
              ) : null}

              <div className="absolute left-3 top-3">
                <span
                  className={cn(
                    "rounded-full !bg-white/85 px-2 py-0.5 text-[11px] font-medium shadow-sm ring-1 ring-white/50 backdrop-blur",
                    status.className,
                  )}
                >
                  {status.label}
                </span>
              </div>

              <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-[15px] font-semibold leading-snug tracking-tight text-white drop-shadow">
                    {trip.title}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-white/85">
                    <MapPin className="h-3 w-3" />
                    {trip.destination}
                  </p>
                </div>
                {TransportIcon ? (
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur"
                    title={transport.label}
                  >
                    <TransportIcon className="h-4 w-4" />
                  </span>
                ) : null}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-border/60 p-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5" />
                  {trip.startDate
                    ? `${formatDate(trip.startDate)}${
                        trip.endDate ? ` - ${formatDate(trip.endDate)}` : ""
                      }`
                    : `${trip.days} 天`}
                </span>
                <span className="flex items-center gap-1.5">
                  <Route className="h-3.5 w-3.5" />
                  {trip.distance > 0 ? `${trip.distance} km` : "里程未记录"}
                </span>
              </div>
              <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                <span>{trip.stationCount} 个站点</span>
                <span>{trip.photoCount} 张照片</span>
                <span className="ml-auto flex items-center gap-0.5 font-medium text-primary/80 transition-colors group-hover:text-primary">
                  查看详情
                  <ChevronRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
                </span>
              </div>
            </div>
          </Card>
        </Link>

        <div className="absolute right-2 top-2">
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                aria-label="行程操作"
                className="h-8 w-8 rounded-full bg-white/60 text-foreground backdrop-blur transition-colors duration-250 hover:bg-white/85"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem asChild>
                <Link href={`/trips/${trip.id}`}>查看详情</Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault();
                  openEdit();
                }}
              >
                <Pencil className="h-4 w-4" />
                编辑行程
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                onSelect={(event) => {
                  event.preventDefault();
                  setDeleting(true);
                }}
              >
                <Trash2 className="h-4 w-4" />
                删除行程
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Dialog
        open={editing}
        onOpenChange={(next) => {
          if (!pending) setEditing(next);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>编辑行程</DialogTitle>
            <DialogDescription>
              修改基本信息，不会影响已生成的行程方案。
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-1">
            <div className="grid gap-1.5">
              <Label htmlFor={`title-${trip.id}`}>旅行名称</Label>
              <Input
                id={`title-${trip.id}`}
                value={form.title}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, title: event.target.value }))
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`destination-${trip.id}`}>城市</Label>
              <Input
                id={`destination-${trip.id}`}
                value={form.destination}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    destination: event.target.value,
                  }))
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor={`start-${trip.id}`}>开始日期</Label>
                <Input
                  id={`start-${trip.id}`}
                  type="date"
                  value={form.startDate}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      startDate: event.target.value,
                    }))
                  }
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`end-${trip.id}`}>结束日期</Label>
                <Input
                  id={`end-${trip.id}`}
                  type="date"
                  value={form.endDate}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, endDate: event.target.value }))
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor={`transport-${trip.id}`}>出行方式</Label>
                <select
                  id={`transport-${trip.id}`}
                  value={form.transportMode}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      transportMode: event.target.value,
                    }))
                  }
                  className="h-10 w-full rounded-xl border border-input bg-card px-3 text-sm transition-colors duration-250 hover:border-primary/30 focus-visible:border-primary/50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/10"
                >
                  <option value="">未设置</option>
                  <option value="plane">飞机</option>
                  <option value="train">高铁 / 火车</option>
                  <option value="car">自驾</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`distance-${trip.id}`}>总里程（km）</Label>
                <Input
                  id={`distance-${trip.id}`}
                  type="number"
                  min={0}
                  step={0.1}
                  value={form.distance}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      distance: event.target.value,
                    }))
                  }
                />
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditing(false)}
              disabled={pending}
            >
              取消
            </Button>
            <Button type="button" onClick={save} disabled={pending}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleting}
        onOpenChange={(next) => {
          if (!pending) setDeleting(next);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>删除这个行程？</DialogTitle>
            <DialogDescription className="leading-relaxed">
              「{trip.title}」将被删除。该行程下的所有方案、打卡、照片和记账将被永久删除，且无法恢复。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleting(false)}
              disabled={pending}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={remove}
              disabled={pending}
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              确认删除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function TripGallery({ trips }: { trips: GalleryTrip[] }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {trips.map((trip) => (
          <TripGalleryCard key={trip.id} trip={trip} />
        ))}
      </div>
      <p className="text-center text-xs text-muted-foreground md:hidden">
        左滑卡片可编辑或删除
      </p>
    </div>
  );
}
