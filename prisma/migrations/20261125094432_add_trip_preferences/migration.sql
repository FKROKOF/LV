-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Trip" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "origin" TEXT,
    "destination" TEXT NOT NULL,
    "destinations" TEXT,
    "days" INTEGER NOT NULL,
    "budget" TEXT NOT NULL,
    "budgetAmount" INTEGER,
    "startDate" DATETIME,
    "endDate" DATETIME,
    "durationDays" INTEGER NOT NULL DEFAULT 0,
    "durationNights" INTEGER NOT NULL DEFAULT 0,
    "arrivalTimeSlot" TEXT,
    "departureTimeSlot" TEXT,
    "arrivalExactTime" TEXT,
    "departureExactTime" TEXT,
    "hotelNeed" TEXT NOT NULL DEFAULT 'need_recommend',
    "hotelDetails" TEXT,
    "travelKeywords" TEXT NOT NULL DEFAULT '[]',
    "travelPace" TEXT NOT NULL DEFAULT 'moderate',
    "transportPreference" TEXT NOT NULL DEFAULT 'ai_recommend',
    "adults" INTEGER NOT NULL DEFAULT 1,
    "children" INTEGER NOT NULL DEFAULT 0,
    "preferences" TEXT NOT NULL DEFAULT '[]',
    "customRequirements" TEXT,
    "status" TEXT NOT NULL DEFAULT 'generating',
    "isVisited" BOOLEAN NOT NULL DEFAULT false,
    "distance" REAL NOT NULL DEFAULT 0,
    "transportMode" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Trip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Trip" ("adults", "budget", "budgetAmount", "children", "createdAt", "customRequirements", "days", "destination", "destinations", "distance", "endDate", "id", "isVisited", "origin", "preferences", "startDate", "status", "title", "transportMode", "userId") SELECT "adults", "budget", "budgetAmount", "children", "createdAt", "customRequirements", "days", "destination", "destinations", "distance", "endDate", "id", "isVisited", "origin", "preferences", "startDate", "status", "title", "transportMode", "userId" FROM "Trip";
DROP TABLE "Trip";
ALTER TABLE "new_Trip" RENAME TO "Trip";
CREATE INDEX "Trip_userId_createdAt_idx" ON "Trip"("userId", "createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
