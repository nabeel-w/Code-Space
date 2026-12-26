import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { env } from "@/env";
import * as schema from "./schema";

/** Any Postgres driver, so tests can use an in-memory database. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

// Kept on globalThis so hot reload in development does not open a new pool each time.
const store = globalThis as unknown as { codeSpaceDb?: Database };

function connect(): Database {
  const pool = new Pool({ connectionString: env().DATABASE_URL, max: 5 });
  attachDatabasePool(pool);
  return drizzle(pool, { schema });
}

export function db(): Database {
  return (store.codeSpaceDb ??= connect());
}
