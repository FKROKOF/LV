-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CheckIn" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "tripId" TEXT NOT NULL,
    "placeName" TEXT NOT NULL,
    "province" TEXT,
    "city" TEXT,
    "country" TEXT NOT NULL DEFAULT '中国',
    "lat" REAL,
    "lng" REAL,
    "photos" TEXT NOT NULL DEFAULT '[]',
    "notes" TEXT NOT NULL DEFAULT '',
    "visitDate" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CheckIn_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "CheckIn_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CheckIn" ("city", "country", "createdAt", "id", "lat", "lng", "notes", "photos", "placeName", "province", "tripId", "userId", "visitDate") SELECT "city", "country", "createdAt", "id", "lat", "lng", "notes", "photos", "placeName", "province", "tripId", "userId", "visitDate" FROM "CheckIn";
DROP TABLE "CheckIn";
ALTER TABLE "new_CheckIn" RENAME TO "CheckIn";
CREATE INDEX "CheckIn_userId_visitDate_idx" ON "CheckIn"("userId", "visitDate");
CREATE INDEX "CheckIn_tripId_visitDate_idx" ON "CheckIn"("tripId", "visitDate");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
