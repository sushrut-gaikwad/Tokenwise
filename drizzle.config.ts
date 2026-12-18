import { defineConfig } from "drizzle-kit";

// Migrations are generated from src/server/db/schema.ts. `npm run db:migrate` applies them to
// the database in DATABASE_URL (read from the environment; never committed).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
