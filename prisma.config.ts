import path from "node:path";
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    // 迁移历史目录：切换 Postgres 后从空库重新生成基线
    // 历史 SQLite 迁移保留在 prisma/migrations，已在 .gitignore 中排除
    path: path.join("prisma", "migrations_pg"),
    seed: "tsx prisma/seed.ts",
  },
});
