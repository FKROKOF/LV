/*
  Warnings:

  - Added the required column `title` to the `Expense` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Expense" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tripId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'expense',
    "title" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "category" TEXT NOT NULL,
    "region" TEXT NOT NULL,
    "payer" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "note" TEXT,
    CONSTRAINT "Expense_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Expense" ("amount", "category", "date", "id", "note", "payer", "region", "tripId", "type") SELECT "amount", "category", "date", "id", "note", "payer", "region", "tripId", "type" FROM "Expense";
DROP TABLE "Expense";
ALTER TABLE "new_Expense" RENAME TO "Expense";
CREATE INDEX "Expense_tripId_date_idx" ON "Expense"("tripId", "date");
CREATE INDEX "Expense_tripId_category_idx" ON "Expense"("tripId", "category");
CREATE INDEX "Expense_tripId_region_idx" ON "Expense"("tripId", "region");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
