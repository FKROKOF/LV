-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_PhotoMeta" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tripId" TEXT NOT NULL,
    "checkInId" TEXT,
    "localDbKey" TEXT NOT NULL,
    "lat" REAL,
    "lng" REAL,
    "takenAt" DATETIME NOT NULL,
    "locationName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PhotoMeta_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PhotoMeta_checkInId_fkey" FOREIGN KEY ("checkInId") REFERENCES "CheckIn" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_PhotoMeta" ("createdAt", "id", "lat", "lng", "localDbKey", "locationName", "takenAt", "tripId") SELECT "createdAt", "id", "lat", "lng", "localDbKey", "locationName", "takenAt", "tripId" FROM "PhotoMeta";
DROP TABLE "PhotoMeta";
ALTER TABLE "new_PhotoMeta" RENAME TO "PhotoMeta";
CREATE UNIQUE INDEX "PhotoMeta_localDbKey_key" ON "PhotoMeta"("localDbKey");
CREATE INDEX "PhotoMeta_tripId_takenAt_idx" ON "PhotoMeta"("tripId", "takenAt");
CREATE INDEX "PhotoMeta_checkInId_takenAt_idx" ON "PhotoMeta"("checkInId", "takenAt");

-- 将历史打卡照片回填到统一元数据表；重复引用保留已有记录，避免阻断迁移
INSERT OR IGNORE INTO "PhotoMeta" (
    "id", "tripId", "checkInId", "localDbKey", "lat", "lng",
    "takenAt", "locationName", "createdAt"
)
SELECT
    'legacy_' || "CheckIn"."id" || '_' || "json_each"."key",
    "CheckIn"."tripId",
    "CheckIn"."id",
    trim("json_each"."value"),
    "CheckIn"."lat",
    "CheckIn"."lng",
    "CheckIn"."visitDate",
    "CheckIn"."placeName",
    "CheckIn"."createdAt"
FROM "CheckIn", json_each("CheckIn"."photos") AS "json_each"
WHERE "json_each"."type" = 'text' AND trim("json_each"."value") <> '';

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
