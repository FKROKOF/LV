-- 绑定联系方式（仅展示用，不参与登录）
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "contactEmail" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "contactPhone" TEXT;
