"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { revalidateFootprintViews } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PhotoLightbox } from "@/components/footprints/photo-lightbox";
import {
  CheckInPhoto,
  isStoredPhotoKey,
} from "@/components/footprints/checkin-photo";
import { compressAndStorePhoto, isImageFile } from "@/lib/photo-processing";
import { deletePhotoBlob } from "@/lib/photo-store";
import { isNativeApp, pickNativePhotos } from "@/lib/photo-picker";

export type TripOption = {
  id: string;
  title: string;
  destination: string;
};

export type CheckInValues = {
  id?: string;
  tripId: string;
  placeName: string;
  visitDate: string;
  notes: string;
  photos?: string[];
  /** 行程内已有的坐标，新建打卡时直接复用，避免重复反查 */
  lat?: number;
  lng?: number;
};

export function toDateInputValue(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}


type CheckInDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trips: TripOption[];
  editing?: CheckInValues | null;
  onSaved: () => void;
  /** 固定在某个行程下打卡（详情页使用） */
  lockTripId?: string;
  /** 是否开放照片上传 / 图片链接 */
  enablePhotos?: boolean;
  /** 按 tripId + placeName 查找已有记录，存在则更新而不是新建 */
  syncByPlace?: boolean;
};

export function CheckInDialog({
  open,
  onOpenChange,
  trips,
  editing,
  onSaved,
  lockTripId,
  enablePhotos = false,
  syncByPlace = false,
}: CheckInDialogProps) {
  const { data: session } = useSession();
  const [tripId, setTripId] = useState("");
  const [placeName, setPlaceName] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoUrl, setPhotoUrl] = useState("");
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const removedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setTripId(editing?.tripId ?? lockTripId ?? trips[0]?.id ?? "");
    setPlaceName(editing?.placeName ?? "");
    setVisitDate(
      editing?.visitDate
        ? toDateInputValue(editing.visitDate)
        : toDateInputValue(new Date()),
    );
    setNotes(editing?.notes ?? "");
    setPhotos(editing?.photos ?? []);
    setPhotoUrl("");
    setPreviewIndex(null);
    setPending(false);
    setUploading(false);
    removedKeysRef.current = new Set();
  }, [open, editing, trips, lockTripId]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || uploading) return;

    if (!tripId || !placeName.trim() || !visitDate) {
      toast.error("请填写行程、地点与打卡日期");
      return;
    }

    setPending(true);
    try {
      const response = await fetch(
        editing?.id ? `/api/footprints/${editing.id}` : "/api/footprints",
        {
          method: editing?.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tripId,
            placeName: placeName.trim(),
            visitDate,
            notes: notes.trim(),
            ...(enablePhotos
              ? {
                  photos,
                  ...(editing?.id
                    ? { basePhotos: editing.photos ?? [] }
                    : {}),
                }
              : {}),
            ...(syncByPlace ? { syncByPlace: true } : {}),
            ...(typeof editing?.lat === "number" &&
            typeof editing?.lng === "number"
              ? { lat: editing.lat, lng: editing.lng }
              : {}),
          }),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        throw new Error(data?.error ?? "保存失败，请稍后重试");
      }

      toast.success(editing?.id ? "足迹已更新" : "足迹已添加");
      await Promise.all(
        Array.from(removedKeysRef.current).map((key) =>
          deletePhotoBlob(key).catch(() => undefined),
        ),
      );
      removedKeysRef.current.clear();
      await revalidateFootprintViews();
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  function appendPhotos(values: string[]) {
    setPhotos((prev) => [...prev, ...values]);
  }

  async function addFiles(files: File[]) {
    if (files.length === 0) return;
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

    setUploading(true);
    try {
      // 每张独立处理，单张失败不影响同批已成功的照片
      const results = await Promise.allSettled(
        selected.map((file) => compressAndStorePhoto(file, userId)),
      );
      const keys = results
        .filter(
          (result): result is PromiseFulfilledResult<string> =>
            result.status === "fulfilled",
        )
        .map((result) => result.value);
      const failed = selected.length - keys.length;

      if (keys.length > 0) {
        setPhotos((prev) => [...prev, ...keys]);
      }
      if (failed > 0) {
        toast.warning(`${keys.length} 张成功，${failed} 张失败`);
      } else {
        toast.success(`${keys.length} 张照片已就绪`);
      }
    } catch {
      toast.error("图片处理失败，请重试");
    } finally {
      setUploading(false);
    }
  }

  async function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    await addFiles(files);
  }

  async function handlePickPhotos() {
    if (uploading) return;

    // App 内唤起系统相册，Web 端使用文件选择器
    if (isNativeApp()) {
      try {
        const files = await pickNativePhotos();
        await addFiles(files);
      } catch {
        toast.error("打开系统相册失败，请稍后重试");
      }
      return;
    }

    fileInputRef.current?.click();
  }

  function removePhoto(index: number) {
    setPhotos((prev) => {
      const photo = prev[index];
      if (photo && isStoredPhotoKey(photo)) {
        removedKeysRef.current.add(photo);
      }
      return prev.filter((_, itemIndex) => itemIndex !== index);
    });
  }

  function addPhotoUrl() {
    const value = photoUrl.trim();
    if (!/^https?:\/\//i.test(value)) {
      toast.error("请输入以 http(s) 开头的图片地址");
      return;
    }
    appendPhotos([value]);
    setPhotoUrl("");
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing?.id ? "编辑足迹" : "添加足迹"}</DialogTitle>
          <DialogDescription>
            填写地点名称后，系统会自动匹配经纬度与所在省市。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {lockTripId ? (
            <div className="space-y-1.5">
              <Label>所属行程</Label>
              <div className="flex h-9 items-center rounded-md border border-input bg-secondary/50 px-3 text-sm text-muted-foreground">
                {trips.find((trip) => trip.id === lockTripId)?.title ?? "当前行程"}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="checkin-trip">所属行程</Label>
              <select
                id="checkin-trip"
                value={tripId}
                onChange={(event) => setTripId(event.target.value)}
                disabled={Boolean(editing?.id)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
              >
                {trips.map((trip) => (
                  <option key={trip.id} value={trip.id}>
                    {trip.title} · {trip.destination}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="checkin-place">地点名称</Label>
            <Input
              id="checkin-place"
              value={placeName}
              onChange={(event) => setPlaceName(event.target.value)}
              placeholder="如：西湖断桥、乌镇西栅"
              maxLength={60}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="checkin-date">打卡日期</Label>
            <Input
              id="checkin-date"
              type="date"
              value={visitDate}
              onChange={(event) => setVisitDate(event.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="checkin-notes">心得（选填）</Label>
            <Textarea
              id="checkin-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="记录下这一刻的见闻与心情…"
              rows={3}
              maxLength={500}
            />
          </div>

          {enablePhotos ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>照片（选填）</Label>
                <span className="text-[11px] text-muted-foreground">
                  已选 {photos.length} 张
                </span>
              </div>

              {photos.length > 0 ? (
                <div className="max-h-[45dvh] overflow-y-auto overscroll-contain pr-1">
                  <div className="grid grid-cols-4 gap-2">
                    {photos.map((photo, index) => (
                      <div
                        key={`${index}-${photo.slice(0, 24)}`}
                        className="group relative aspect-square overflow-hidden rounded-md bg-secondary"
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewIndex(index)}
                          className="block h-full w-full"
                          aria-label={`预览照片 ${index + 1}`}
                        >
                          <CheckInPhoto
                            photo={photo}
                            alt={`照片 ${index + 1}`}
                            className="h-full w-full object-cover transition-opacity hover:opacity-90"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePhoto(index)}
                          className="group/remove absolute right-0 top-0 z-10 flex h-11 w-11 items-start justify-end p-1 text-white sm:right-1 sm:top-1 sm:h-5 sm:w-5 sm:p-0"
                          aria-label="移除照片"
                        >
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black/60 transition-colors group-hover/remove:bg-black/80 sm:h-full sm:w-full">
                            <X className="h-3 w-3" />
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleFiles}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePickPhotos}
                  disabled={uploading}
                >
                  {uploading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3.5 w-3.5" />
                  )}
                  {uploading ? "正在处理照片…" : "上传本地图片"}
                </Button>
                <span className="text-[11px] text-muted-foreground">
                  自动压缩并存入本机 · 点击缩略图可放大
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Input
                  value={photoUrl}
                  onChange={(event) => setPhotoUrl(event.target.value)}
                  placeholder="或粘贴图片网址 https://..."
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="shrink-0"
                  onClick={addPhotoUrl}
                >
                  添加
                </Button>
              </div>
            </div>
          ) : null}

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={pending}
            >
              取消
            </Button>
            <Button
              type="submit"
              disabled={pending || uploading || trips.length === 0}
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {editing?.id ? "保存修改" : "添加足迹"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

      <PhotoLightbox
        photos={photos}
        index={previewIndex}
        onClose={() => setPreviewIndex(null)}
        onIndexChange={setPreviewIndex}
      />
    </>
  );
}
