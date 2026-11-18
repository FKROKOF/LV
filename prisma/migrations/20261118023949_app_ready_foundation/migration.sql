-- CreateTable
CREATE TABLE "PhotoMeta" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tripId" TEXT NOT NULL,
    "localDbKey" TEXT NOT NULL,
    "lat" REAL NOT NULL,
    "lng" REAL NOT NULL,
    "takenAt" DATETIME NOT NULL,
    "locationName" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PhotoMeta_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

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
    "adults" INTEGER NOT NULL DEFAULT 1,
    "children" INTEGER NOT NULL DEFAULT 0,
    "preferences" TEXT NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'generating',
    "isVisited" BOOLEAN NOT NULL DEFAULT false,
    "distance" REAL NOT NULL DEFAULT 0,
    "transportMode" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Trip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Trip" ("adults", "budget", "budgetAmount", "children", "createdAt", "days", "destination", "destinations", "endDate", "id", "isVisited", "origin", "preferences", "startDate", "status", "title", "userId") SELECT "adults", "budget", "budgetAmount", "children", "createdAt", "days", "destination", "destinations", "endDate", "id", "isVisited", "origin", "preferences", "startDate", "status", "title", "userId" FROM "Trip";
DROP TABLE "Trip";
ALTER TABLE "new_Trip" RENAME TO "Trip";
CREATE INDEX "Trip_userId_createdAt_idx" ON "Trip"("userId", "createdAt");
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "phone" TEXT,
    "email" TEXT,
    "passwordHash" TEXT NOT NULL,
    "avatarStyle" TEXT NOT NULL DEFAULT 'sunset',
    "theme" TEXT NOT NULL DEFAULT 'spring',
    "viewMode" TEXT NOT NULL DEFAULT 'footprint',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_User" ("avatarStyle", "createdAt", "email", "id", "passwordHash", "phone") SELECT "avatarStyle", "createdAt", "email", "id", "passwordHash", "phone" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "PhotoMeta_localDbKey_key" ON "PhotoMeta"("localDbKey");

-- CreateIndex
CREATE INDEX "PhotoMeta_tripId_takenAt_idx" ON "PhotoMeta"("tripId", "takenAt");
