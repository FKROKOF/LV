"use client";

/* eslint-disable @next/next/no-img-element */

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Images,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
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
import { usePhotoImport, type ImportedPhoto } from "@/hooks/use-photo-import";

export type ImportTrip = {
  id: string;
  title: string;
  destination: string;
  startDate: string | null;
  endDate: string | null;
};

const DAY = 86_400_000;

function matchTrip(trips: ImportTrip[], takenAt: string) {
  const time = new Date(takenAt).getTime();
  return trips.find((trip) => {
    if (!trip.startDate) return false;
    const start = new Date(trip.startDate).getTime();
    const end = new Date(trip.endDate ?? trip.startDate).getTime() + DAY - 1;
    return time >= start && time <= end;
  });
}

function toDateKey(value: string) {
  const date = new Date(value);
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function dateLabel(key: string) {
  const [year, month, day] = key.split("-");
  return `${year}年${Number(month)}月${Number(day)}日`;
}

function payloadOf(photos: ImportedPhoto[]) {
  return photos.map((photo) => ({
    localDbKey: photo.localDbKey,
    lat: photo.lat,
    lng: photo.lng,
    takenAt: photo.takenAt,
  }));
}

function ThumbGrid({ photos }: { photos: ImportedPhoto[] }) {
  const visible = photos.slice(0, 8);
  return (
    <div className="mt-2.5 grid grid-cols-6 gap-1.5 sm:grid-cols-8">
      {visible.map((photo) => (
        <div
          key={photo.localDbKey}
          className="relative aspect-square overflow-hidden rounded-md bg-secondary"
        >
          <img
            src={photo.previewUrl}
            alt={photo.fileName}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        </div>
      ))}
      {photos.length > visible.length ? (
        <div className="flex aspect-square items-center justify-center rounded-md bg-secondary text-[11px] text-muted-foreground">
          +{photos.length - visible.length}
        </div>
      ) : null}
    </div>
  );
}

export function PhotoImporter({ trips }: { trips: ImportTrip[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const {
    processing,
    total,
    processed,
    skipped,
    failed,
    photos,
    importFiles,
    reset,
  } = usePhotoImport();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const groups = useMemo(() => {
    const map = new Map<string, ImportedPhoto[]>();
    for (const photo of photos) {
      const trip = matchTrip(trips, photo.takenAt);
      if (!trip) continue;
      const list = map.get(trip.id) ?? [];
      list.push(photo);
      map.set(trip.id, list);
    }
    return trips
      .map((trip) => ({ trip, photos: map.get(trip.id) ?? [] }))
      .filter((group) => group.photos.length > 0);
  }, [photos, trips]);

  const unmatchedGroups = useMemo(() => {
    const map = new Map<string, ImportedPhoto[]>();
    for (const photo of photos) {
      if (matchTrip(trips, photo.takenAt)) continue;
      const key = toDateKey(photo.takenAt);
      const list = map.get(key) ?? [];
      list.push(photo);
      map.set(key, list);
    }
    return Array.from(map.entries())
      .map(([date, items]) => ({ date, photos: items }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [photos, trips]);

  const unmatchedCount = unmatchedGroups.reduce(
    (sum, group) => sum + group.photos.length,
    0,
  );

  async function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = event.target.files;
    if (!files?.length) return;
    await importFiles(files);
    event.target.value = "";
  }

  function startSave() {
    if (photos.length === 0 || processing) return;
    if (unmatchedGroups.length > 0) {
      setConfirmOpen(true);
      return;
    }
    void submit(false);
  }

  async function submit(createTrips: boolean) {
    if (saving) return;
    setSaving(true);
    try {
      const response = await fetch("/api/photos/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matched: groups.map((group) => ({
            tripId: group.trip.id,
            photos: payloadOf(group.photos),
          })),
          newTrips: createTrips
            ? unmatchedGroups.map((group) => ({
                startDate: group.date,
                endDate: group.date,
                photos: payloadOf(group.photos),
              }))
            : [],
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        imported?: number;
        createdTrips?: number;
        error?: string;
      } | null;

      if (!response.ok) {
        throw new Error(data?.error ?? "导入失败，请稍后重试");
      }

      toast.success(
        `已导入 ${data?.imported ?? 0} 张照片${
          data?.createdTrips ? `，新建 ${data.createdTrips} 个行程` : ""
        }`,
      );
      setConfirmOpen(false);
      reset();
      router.push("/trips");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "导入失败，请稍后重试",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        className="hidden"
        onChange={handleChange}
      />

      <Card className="border-dashed">
        <CardContent className="p-0">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={processing}
            className="flex w-full flex-col items-center gap-3 rounded-xl px-6 py-10 text-center transition-colors hover:bg-secondary/40 disabled:cursor-not-allowed"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-500 text-white shadow-lg shadow-blue-500/20">
              {processing ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <Images className="h-6 w-6" />
              )}
            </span>
            <div>
              <p className="text-sm font-medium">
                {processing
                  ? "正在读取照片…"
                  : total > 0
                    ? "继续添加照片"
                    : "从相册选择照片"}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                支持 JPG / PNG / HEIC，需包含 GPS 信息
                <br />
                照片压缩后仅保存在本机，不上传服务器
              </p>
            </div>
          </button>
        </CardContent>
      </Card>

      {processing || total > 0 ? (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">
                {processing
                  ? `正在解析 ${processed}/${total} 张照片...`
                  : "解析完成"}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {photos.length} 张可用
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-300"
                style={{
                  width: `${total ? Math.round((processed / total) * 100) : 0}%`,
                }}
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
              {skipped > 0 ? (
                <span className="text-amber-600">
                  已跳过 {skipped} 张无定位照片
                </span>
              ) : null}
              {failed > 0 ? (
                <span className="text-amber-600">
                  另有 {failed} 张解析失败
                </span>
              ) : null}
              {photos.length > 0 ? (
                <span className="text-muted-foreground">
                  匹配到 {groups.length} 个行程
                </span>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {groups.map((group) => (
        <Card key={group.trip.id}>
          <CardContent className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {group.trip.title}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {group.trip.destination} · {group.photos.length} 张
                </p>
              </div>
              <Badge variant="secondary" className="shrink-0 font-normal">
                已匹配
              </Badge>
            </div>
            <ThumbGrid photos={group.photos} />
          </CardContent>
        </Card>
      ))}

      {unmatchedGroups.length > 0 ? (
        <Card className="border-amber-200 bg-amber-50/50">
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-amber-700">
              <AlertTriangle className="h-4 w-4" />
              未匹配到行程 · {unmatchedCount} 张
            </div>
            {unmatchedGroups.map((group) => (
              <div key={group.date} className="rounded-lg bg-background/70 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{dateLabel(group.date)}</span>
                  <span className="text-muted-foreground">
                    {group.photos.length} 张
                  </span>
                </div>
                <ThumbGrid photos={group.photos} />
              </div>
            ))}
            <p className="text-[11px] leading-relaxed text-amber-700/80">
              保存时会询问是否按日期创建新行程。
            </p>
          </CardContent>
        </Card>
      ) : null}

      {photos.length > 0 ? (
        <div className="flex items-center gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            className="h-11 sm:h-9"
            onClick={reset}
            disabled={processing || saving}
          >
            清空
          </Button>
          <Button
            type="button"
            className="flex-1"
            onClick={startSave}
            disabled={processing || saving}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            保存到行程
          </Button>
        </div>
      ) : null}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              有 {unmatchedCount} 张照片未匹配到行程
            </DialogTitle>
            <DialogDescription>
              是否按拍摄日期创建新行程？创建后将自动归档这些照片。
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-60 space-y-2 overflow-y-auto py-1">
            {unmatchedGroups.map((group) => (
              <div
                key={group.date}
                className="flex items-center justify-between rounded-lg bg-secondary px-3 py-2 text-sm"
              >
                <span>{dateLabel(group.date)}</span>
                <span className="text-xs text-muted-foreground">
                  {group.photos.length} 张 → 新建 1 个行程
                </span>
              </div>
            ))}
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={saving}
            >
              取消
            </Button>
            <Button
              type="button"
              onClick={() => void submit(true)}
              disabled={saving}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              创建并保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
