"use client";

/* eslint-disable @next/next/no-img-element */

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  CalendarDays,
  Camera,
  ImagePlus,
  Loader2,
  MapPin,
  MapPinned,
  Pencil,
  Trash2,
  ZoomIn,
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
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  CheckInDialog,
  type CheckInValues,
} from "@/components/footprints/check-in-dialog";
import { PhotoLightbox } from "@/components/footprints/photo-lightbox";
import { CheckInPhoto } from "@/components/footprints/checkin-photo";
import { compressAndStorePhoto, isImageFile } from "@/lib/photo-processing";
import { deletePhotoBlobs } from "@/lib/photo-store";
import { isNativeApp, pickNativePhotos } from "@/lib/photo-picker";

export type DetailCheckIn = {
  id: string;
  placeName: string;
  province: string | null;
  city: string;
  country: string;
  visitDate: string;
  notes: string;
  photos: string[];
};

export type TripDetail = {
  id: string;
  title: string;
  destination: string;
  origin: string | null;
  days: number;
  startDate: string | null;
  endDate: string | null;
  checkIns: DetailCheckIn[];
};

function formatRange(start: string | null, end: string | null) {
  if (!start) return null;
  if (!end || start === end) return formatDate(start);
  return `${formatDate(start)} - ${formatDate(end)}`;
}

export function FootprintDetail({ trip }: { trip: TripDetail }) {
  const router = useRouter();
  const { data: session } = useSession();
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<CheckInValues | null>(null);
  const [deleting, setDeleting] = useState<DetailCheckIn | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [preview, setPreview] = useState<{
    photos: string[];
    index: number;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<DetailCheckIn | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const tripOptions = [
    { id: trip.id, title: trip.title, destination: trip.destination },
  ];
  const range = formatRange(trip.startDate, trip.endDate);
  const cityCount = new Set(trip.checkIns.map((item) => item.city)).size;

  function handleSaved() {
    router.refresh();
  }

  function startEditing(item: DetailCheckIn) {
    setEditing({
      id: item.id,
      tripId: trip.id,
      placeName: item.placeName,
      visitDate: item.visitDate,
      notes: item.notes,
      photos: item.photos,
    });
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
      await deletePhotoBlobs(data?.photoKeys ?? deleting.photos);
      toast.success("打卡已删除");
      setDeleting(null);
      await revalidateFootprintViews();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败，请稍后重试");
    } finally {
      setDeletePending(false);
    }
  }

  async function uploadPhotos(target: DetailCheckIn, files: File[]) {
    const selected = files.filter(isImageFile);
    if (selected.length === 0) {
      toast.error("请选择图片文件");
      return;
    }
    const userId = session?.user?.id;
    if (!userId) {
      toast.error("登录状态已失效，请重新登录");
      return;
    }

    let keys: string[] = [];
    let persisted = false;
    setUploadingId(target.id);
    try {
      // 每张独立处理，成功的 Key 始终保留并继续入库
      const results = await Promise.allSettled(
        selected.map((file) => compressAndStorePhoto(file, userId)),
      );
      keys = results
        .filter(
          (result): result is PromiseFulfilledResult<string> =>
            result.status === "fulfilled",
        )
        .map((result) => result.value);
      const failed = selected.length - keys.length;
      if (keys.length === 0) {
        toast.warning(`0 张成功，${failed} 张失败`);
        return;
      }

      const response = await fetch(`/api/footprints/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photos: [...target.photos, ...keys],
          basePhotos: target.photos,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "照片保存失败");
      }
      persisted = true;

      if (failed > 0) {
        toast.warning(`${keys.length} 张成功，${failed} 张失败`);
      } else {
        toast.success(`已添加 ${keys.length} 张照片`);
      }
      await revalidateFootprintViews();
      router.refresh();
    } catch (error) {
      if (!persisted) await deletePhotoBlobs(keys);
      toast.error(
        error instanceof Error ? error.message : "照片添加失败，请稍后重试",
      );
    } finally {
      setUploadingId(null);
    }
  }

  async function handlePhotoFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    const target = uploadTargetRef.current;
    uploadTargetRef.current = null;
    if (!target || files.length === 0) return;
    await uploadPhotos(target, files);
  }

  async function handleAddPhotos(item: DetailCheckIn) {
    if (uploadingId) return;

    // App 内唤起系统相册，Web 端使用文件选择器
    if (isNativeApp()) {
      try {
        const files = await pickNativePhotos();
        if (files.length) await uploadPhotos(item, files);
      } catch {
        toast.error("打开系统相册失败，请稍后重试");
      }
      return;
    }

    uploadTargetRef.current = item;
    fileInputRef.current?.click();
  }

  return (
    <>
      <div className="mb-5">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="-ml-2 h-8 text-muted-foreground"
        >
          <Link href="/footprints/timeline">
            <ArrowLeft className="h-4 w-4" />
            返回时间轴
          </Link>
        </Button>
      </div>

      <Card className="mb-6">
        <CardContent className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-6">
          <div className="flex min-w-0 items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 via-indigo-500 to-violet-500 text-xl font-semibold text-white">
              {trip.destination.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
                {trip.title}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {trip.origin ? `${trip.origin} → ` : ""}
                  {trip.destination}
                </span>
                {range ? (
                  <span className="flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {range}
                  </span>
                ) : null}
                <span>{trip.days} 天</span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <Badge variant="secondary" className="font-normal">
                  {trip.checkIns.length} 次打卡
                </Badge>
                <Badge variant="secondary" className="font-normal">
                  {cityCount} 座城市
                </Badge>
              </div>
            </div>
          </div>

          <Button
            type="button"
            onClick={() => setAddOpen(true)}
            className="shrink-0"
          >
            <Camera className="h-4 w-4" />
            添加打卡
          </Button>
        </CardContent>
      </Card>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold">打卡记录</h2>
        <span className="text-xs text-muted-foreground">按时间倒序</span>
      </div>

      {trip.checkIns.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <MapPinned className="h-6 w-6" />
            </span>
            <div>
              <p className="text-sm font-medium">这次旅行还没有打卡</p>
              <p className="mt-1 text-xs text-muted-foreground">
                上传照片、写下心得，记录旅途中的每个瞬间
              </p>
            </div>
            <Button type="button" size="sm" onClick={() => setAddOpen(true)}>
              <Camera className="h-4 w-4" />
              添加打卡
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {trip.checkIns.map((item) => (
            <Card key={item.id} className="overflow-hidden">
              <CardContent className="p-4 sm:p-5">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate font-medium">{item.placeName}</h3>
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

                    <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {formatDate(item.visitDate)}
                    </p>

                    {item.notes ? (
                      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                        {item.notes}
                      </p>
                    ) : null}

                    {item.photos.length > 0 ? (
                      <div
                        className={cn(
                          "mt-3 grid gap-1",
                          item.photos.length === 1
                            ? "grid-cols-1"
                            : "grid-cols-3",
                        )}
                      >
                        {item.photos.slice(0, 9).map((photo, index) => (
                          <button
                            key={`${item.id}-${index}`}
                            type="button"
                            onClick={() =>
                              setPreview({ photos: item.photos, index })
                            }
                            className={cn(
                              "group/photo relative block cursor-zoom-in overflow-hidden rounded-lg bg-secondary",
                              item.photos.length === 1
                                ? "aspect-[16/9] w-full"
                                : "aspect-square",
                            )}
                            aria-label={`查看 ${item.placeName} 照片 ${index + 1}`}
                          >
                            <CheckInPhoto
                              photo={photo}
                              alt={`${item.placeName} 照片 ${index + 1}`}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover/photo:scale-105"
                            />
                            {item.photos.length > 9 && index === 8 ? (
                              <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-semibold text-white backdrop-blur-[1px]">
                                +{item.photos.length - 8}
                              </span>
                            ) : (
                              <span className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 transition-all duration-200 group-hover/photo:bg-black/20 group-hover/photo:opacity-100">
                                <ZoomIn className="h-5 w-5 text-white drop-shadow" />
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 text-muted-foreground sm:h-8 sm:w-8"
                      aria-label={`为 ${item.placeName} 添加照片`}
                      title="添加照片"
                      disabled={uploadingId !== null}
                      onClick={() => handleAddPhotos(item)}
                    >
                      {uploadingId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ImagePlus className="h-4 w-4" />
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 text-muted-foreground sm:h-8 sm:w-8"
                      aria-label={`编辑 ${item.placeName}`}
                      disabled={uploadingId !== null}
                      onClick={() => startEditing(item)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 text-muted-foreground sm:h-8 sm:w-8 hover:text-destructive"
                      aria-label={`删除 ${item.placeName}`}
                      disabled={uploadingId !== null}
                      onClick={() => setDeleting(item)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <CheckInDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        trips={tripOptions}
        lockTripId={trip.id}
        enablePhotos
        onSaved={handleSaved}
      />

      <CheckInDialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        trips={tripOptions}
        lockTripId={trip.id}
        enablePhotos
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
            <DialogTitle>删除这条打卡？</DialogTitle>
            <DialogDescription>
              「{deleting?.placeName}」的照片与心得将被删除，此操作不可撤销。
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

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handlePhotoFiles}
      />

      <PhotoLightbox
        photos={preview?.photos ?? []}
        index={preview?.index ?? null}
        onClose={() => setPreview(null)}
        onIndexChange={(index) =>
          setPreview((prev) => (prev ? { ...prev, index } : prev))
        }
      />
    </>
  );
}
