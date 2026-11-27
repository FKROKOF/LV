-- CreateTable
CREATE TABLE "CityTicket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "cityName" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CityTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "CityTicket_userId_updatedAt_idx" ON "CityTicket"("userId", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CityTicket_userId_cityName_key" ON "CityTicket"("userId", "cityName");
