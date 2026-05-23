import "dotenv/config";
import path from "node:path";
import { defineConfig, env } from "prisma/config";

// Prisma 7 no longer reads the connection URL from schema.prisma or auto-loads
// .env. Migrate/Studio/introspection read the datasource URL from here; the
// runtime PrismaClient connects via the pg driver adapter (see src/lib/db.ts).
export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    path: path.join("prisma", "migrations"),
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
