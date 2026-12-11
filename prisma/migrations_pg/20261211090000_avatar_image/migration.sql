-- 自定义头像：图片单独建表，避免 User 的常规查询（好友列表、聊天成员）带出二进制
CREATE TABLE "public"."AvatarImage" (
    "userId" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AvatarImage_pkey" PRIMARY KEY ("userId")
);

ALTER TABLE "public"."AvatarImage" ADD CONSTRAINT "AvatarImage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
