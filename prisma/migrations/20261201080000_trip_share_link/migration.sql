-- 只读分享：为行程生成唯一令牌，可随时撤销
ALTER TABLE "Trip" ADD COLUMN "shareToken" TEXT;
ALTER TABLE "Trip" ADD COLUMN "shareCreatedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Trip_shareToken_key" ON "Trip"("shareToken");
