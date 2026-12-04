-- 2026-12-02 面对面建群：TripGroup 增加 passcode，新增 GroupMessage / GroupExpense

ALTER TABLE "TripGroup" ADD COLUMN "passcode" TEXT;
ALTER TABLE "TripGroup" ADD COLUMN "passcodeExpiresAt" TIMESTAMP;
CREATE INDEX "TripGroup_passcode_idx" ON "TripGroup"("passcode");

CREATE TABLE "GroupMessage" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "senderId" TEXT,
    "type" TEXT NOT NULL DEFAULT 'text',
    "content" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GroupMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "GroupMessage_groupId_createdAt_idx" ON "GroupMessage"("groupId", "createdAt");
CREATE INDEX "GroupMessage_senderId_idx" ON "GroupMessage"("senderId");

CREATE TABLE "GroupExpense" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "payerId" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "category" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "date" TIMESTAMP NOT NULL,
    "splitMembers" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GroupExpense_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "GroupExpense_groupId_date_idx" ON "GroupExpense"("groupId", "date");
