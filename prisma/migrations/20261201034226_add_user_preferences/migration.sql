-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "phone" TEXT,
    "email" TEXT,
    "passwordHash" TEXT NOT NULL,
    "nickname" TEXT,
    "bio" TEXT,
    "avatarStyle" TEXT NOT NULL DEFAULT 'sunset',
    "theme" TEXT NOT NULL DEFAULT 'spring',
    "viewMode" TEXT NOT NULL DEFAULT 'footprint',
    "preferences" TEXT NOT NULL DEFAULT '[]',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_User" ("avatarStyle", "bio", "createdAt", "email", "id", "nickname", "passwordHash", "phone", "theme", "viewMode") SELECT "avatarStyle", "bio", "createdAt", "email", "id", "nickname", "passwordHash", "phone", "theme", "viewMode" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
