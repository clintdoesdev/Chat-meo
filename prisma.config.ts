import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations need a direct (unpooled) connection; the app itself uses DATABASE_URL, which can
    // be a pooled one. Hosts that only give one URL work with DATABASE_URL alone.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL,
  },
});
