-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_CityTicket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "cityName" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "coverPhotoUrl" TEXT,
    "customPhotoCount" INTEGER,
    "customDistance" REAL,
    "customStartDate" DATETIME,
    "customEndDate" DATETIME,
    "templateStyle" TEXT NOT NULL DEFAULT 'classic',
    "themeColor" TEXT NOT NULL DEFAULT 'default',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CityTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_CityTicket" ("cityName", "createdAt", "id", "notes", "updatedAt", "userId") SELECT "cityName", "createdAt", "id", "notes", "updatedAt", "userId" FROM "CityTicket";
DROP TABLE "CityTicket";
ALTER TABLE "new_CityTicket" RENAME TO "CityTicket";
CREATE INDEX "CityTicket_userId_updatedAt_idx" ON "CityTicket"("userId", "updatedAt");
CREATE UNIQUE INDEX "CityTicket_userId_cityName_key" ON "CityTicket"("userId", "cityName");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
