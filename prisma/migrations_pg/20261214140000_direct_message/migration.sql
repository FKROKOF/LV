-- 一对一私聊（与站内通知 Message 分表：通知里有好友申请 / 群邀请 / 攻略分享，
-- 聊天记录混进去会把通知列表冲掉，未读数也分不开算）
CREATE TABLE IF NOT EXISTS "public"."DirectMessage" (
    "id" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "receiverId" TEXT NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DirectMessage_pkey" PRIMARY KEY ("id")
);

-- 两人之间的时间线（任一方向都要走索引）
CREATE INDEX IF NOT EXISTS "DirectMessage_senderId_receiverId_createdAt_idx" ON "public"."DirectMessage"("senderId", "receiverId", "createdAt");
CREATE INDEX IF NOT EXISTS "DirectMessage_receiverId_senderId_createdAt_idx" ON "public"."DirectMessage"("receiverId", "senderId", "createdAt");
CREATE INDEX IF NOT EXISTS "DirectMessage_receiverId_isRead_idx" ON "public"."DirectMessage"("receiverId", "isRead");

ALTER TABLE "public"."DirectMessage" DROP CONSTRAINT IF EXISTS "DirectMessage_senderId_fkey";
ALTER TABLE "public"."DirectMessage" ADD CONSTRAINT "DirectMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "public"."DirectMessage" DROP CONSTRAINT IF EXISTS "DirectMessage_receiverId_fkey";
ALTER TABLE "public"."DirectMessage" ADD CONSTRAINT "DirectMessage_receiverId_fkey" FOREIGN KEY ("receiverId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
