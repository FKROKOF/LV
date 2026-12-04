-- 2026-12-02 密码找回私密问题
ALTER TABLE "User" ADD COLUMN "securityQuestion" TEXT;
ALTER TABLE "User" ADD COLUMN "securityAnswerHash" TEXT;
