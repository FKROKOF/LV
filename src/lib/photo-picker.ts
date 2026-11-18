import { Capacitor } from "@capacitor/core";
import { isImageFile } from "@/lib/photo-processing";

export function isNativeApp() {
  return Capacitor.isNativePlatform();
}

/**
 * 原生相册选图：Capacitor App 内走系统相册（Android Photo Picker / iOS PHPicker）。
 * 返回的 webPath 是本地文件地址，读取为 Blob 后转成 File，复用后续压缩与存储流程。
 * limit 不传或传 0 表示不限数量。
 */
export async function pickNativePhotos(limit = 0): Promise<File[]> {
  const { Camera } = await import("@capacitor/camera");
  const { photos } = await Camera.pickImages({ quality: 90, limit });

  const files = await Promise.all(
    photos.map(async (photo, index) => {
      if (!photo.webPath) return null;
      const response = await fetch(photo.webPath);
      const blob = await response.blob();
      const type = blob.type || "image/jpeg";
      const ext = type.split("/")[1] || "jpg";
      return new File([blob], `album-${Date.now()}-${index}.${ext}`, { type });
    }),
  );

  return files.filter((file): file is File =>
    Boolean(file && isImageFile(file)),
  );
}
