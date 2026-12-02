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

export function createPhotoKey(userId: string) {
  const prefix = `photo_${userId}_`;
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}${crypto.randomUUID()}`;
  }
  return `${prefix}${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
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

export async function deletePhotoBlobs(keys: string[]) {
  const storedKeys = Array.from(
    new Set(keys.filter((key) => key.startsWith("photo_"))),
  );
  await Promise.allSettled(storedKeys.map((key) => photoStore.removeItem(key)));
}

/** 扫描当前账号的本地 Blob，仅删除服务端确认已无数据库引用的项。 */
export async function cleanupOrphanPhotoBlobs(userId: string) {
  const prefix = `photo_${userId}_`;
  const keys = (await photoStore.keys()).filter((key) => key.startsWith(prefix));
  if (keys.length === 0) return;

  const response = await fetch("/api/photos/orphans", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ keys }),
  });
  if (!response.ok) throw new Error("本地照片清理校验失败");

  const data = (await response.json()) as { orphanKeys?: unknown };
  const candidates = new Set(keys);
  const orphanKeys = Array.isArray(data.orphanKeys)
    ? data.orphanKeys.filter(
        (key): key is string =>
          typeof key === "string" && key.startsWith(prefix) && candidates.has(key),
      )
    : [];
  await deletePhotoBlobs(orphanKeys);
}
