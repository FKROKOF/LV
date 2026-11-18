import localforage from "localforage";

/**
 * 照片原文件存储在浏览器 IndexedDB 中（SQLite 只存元数据）。
 * 未来迁移到 App 时，只需把这里的实现替换为 Capacitor Filesystem，
 * 业务层调用的 savePhotoBlob / getPhotoBlob / deletePhotoBlob 保持不变。
 */
const photoStore = localforage.createInstance({
  name: "bovue",
  storeName: "photos",
  description: "旅行照片本地存储（IndexedDB）",
});

export function createPhotoKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `photo_${crypto.randomUUID()}`;
  }
  return `photo_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

export async function savePhotoBlob(key: string, blob: Blob) {
  await photoStore.setItem(key, blob);
}

export async function getPhotoBlob(key: string) {
  return photoStore.getItem<Blob>(key);
}

export async function deletePhotoBlob(key: string) {
  await photoStore.removeItem(key);
}
