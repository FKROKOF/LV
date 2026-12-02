import { createPhotoKey, savePhotoBlob } from "@/lib/photo-store";

export const PHOTO_COMPRESSION_OPTIONS = {
  maxSizeMB: 0.8,
  maxWidthOrHeight: 1600,
  useWebWorker: true,
  fileType: "image/jpeg",
};

export function isImageFile(file: File) {
  return file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name);
}

/**
 * 压缩图片并写入 IndexedDB，返回可供数据库保存的 Key。
 * 相册批量导入与打卡照片共用这一条处理链路。
 */
export async function compressAndStorePhoto(file: File, userId: string) {
  const { default: imageCompression } = await import("browser-image-compression");
  const compressed = await imageCompression(file, PHOTO_COMPRESSION_OPTIONS);
  const key = createPhotoKey(userId);
  await savePhotoBlob(key, compressed);
  return key;
}
