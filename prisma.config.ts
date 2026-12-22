import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Prefer Neon's direct connection for migrations; the app URL is a fallback
    // so Prisma Client generation also works when only DATABASE_URL is set.
    url: process.env.DIRECT_DATABASE_URL ?? env("DATABASE_URL"),
  },
});
