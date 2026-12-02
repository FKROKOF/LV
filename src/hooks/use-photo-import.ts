"use client";

import { useCallback, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import exifr from "exifr";
import {
  compressAndStorePhoto,
  isImageFile,
} from "@/lib/photo-processing";

export type ImportedPhoto = {
  localDbKey: string;
  lat: number;
  lng: number;
  takenAt: string;
  fileName: string;
  previewUrl: string;
};

export type PhotoImportState = {
  processing: boolean;
  total: number;
  processed: number;
  skipped: number;
  failed: number;
  photos: ImportedPhoto[];
};

const INITIAL_STATE: PhotoImportState = {
  processing: false,
  total: 0,
  processed: 0,
  skipped: 0,
  failed: 0,
  photos: [],
};

// 同时解析/压缩的任务数，避免一次性占满内存
const CONCURRENCY = 3;

/**
 * 相册照片导入：读取 EXIF（GPS / 拍摄时间）→ 压缩 → 写入 IndexedDB。
 * 未来接入 Capacitor 时，仅需替换这里的选择/读取实现（Camera / Media 插件），
 * 上层页面与元数据结构不变。
 */
export function usePhotoImport(options: { requireGps?: boolean } = {}) {
  const { data: session } = useSession();
  const requireGps = options.requireGps !== false;
  const [state, setState] = useState<PhotoImportState>(INITIAL_STATE);
  const runningRef = useRef(false);
  const previewUrlsRef = useRef<string[]>([]);

  const reset = useCallback(() => {
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current = [];
    runningRef.current = false;
    setState(INITIAL_STATE);
  }, []);

  const importFiles = useCallback(async (input: FileList | File[]) => {
    if (runningRef.current) return;
    const userId = session?.user?.id;
    if (!userId) return;

    const files = Array.from(input).filter(isImageFile);
    if (files.length === 0) return;

    runningRef.current = true;
    // 追加而非覆盖：再次选择照片时保留上一批已解析的结果
    setState((prev) => ({
      ...prev,
      processing: true,
      total: prev.total + files.length,
    }));

    let cursor = 0;

    const worker = async () => {
      while (cursor < files.length) {
        const file = files[cursor];
        cursor += 1;

        try {
          const exif = await exifr.parse(file, {
            gps: true,
            exif: true,
            tiff: true,
          });
          const rawLat = Number(exif?.latitude);
          const rawLng = Number(exif?.longitude);
          const hasGps =
            Number.isFinite(rawLat) &&
            Number.isFinite(rawLng) &&
            Math.abs(rawLat) <= 90 &&
            Math.abs(rawLng) <= 180;

          // 打卡照片必须带定位；仅作为票根封面时允许无 GPS 的照片
          if (requireGps && !hasGps) {
            setState((prev) => ({
              ...prev,
              processed: prev.processed + 1,
              skipped: prev.skipped + 1,
            }));
            continue;
          }

          const lat = hasGps ? rawLat : 0;
          const lng = hasGps ? rawLng : 0;

          const takenSource =
            exif?.DateTimeOriginal ?? exif?.CreateDate ?? exif?.ModifyDate;
          const parsedTakenAt = takenSource ? new Date(takenSource) : null;
          const takenAt =
            parsedTakenAt && !Number.isNaN(parsedTakenAt.getTime())
              ? parsedTakenAt
              : new Date(file.lastModified);

          const localDbKey = await compressAndStorePhoto(file, userId);

          const previewUrl = URL.createObjectURL(file);
          previewUrlsRef.current.push(previewUrl);

          const photo: ImportedPhoto = {
            localDbKey,
            lat,
            lng,
            takenAt: takenAt.toISOString(),
            fileName: file.name,
            previewUrl,
          };

          setState((prev) => ({
            ...prev,
            processed: prev.processed + 1,
            photos: [...prev.photos, photo],
          }));
        } catch {
          setState((prev) => ({
            ...prev,
            processed: prev.processed + 1,
            failed: prev.failed + 1,
          }));
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, files.length) }, worker),
    );

    setState((prev) => ({ ...prev, processing: false }));
    runningRef.current = false;
  }, [requireGps, session?.user?.id]);

  return { ...state, importFiles, reset };
}
