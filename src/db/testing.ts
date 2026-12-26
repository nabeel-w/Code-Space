import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from ".";
import * as schema from "./schema";

/** An in-memory Postgres with the real migrations applied. */
export async function createTestDatabase(): Promise<Database> {
  const database = drizzle(new PGlite(), { schema });
  await migrate(database, { migrationsFolder: "src/db/migrations" });
  return database;
}

export async function createTestUser(database: Database, id: string) {
  await database.insert(schema.user).values({ id, name: id, email: `${id}@example.com` });
  return id;
}
