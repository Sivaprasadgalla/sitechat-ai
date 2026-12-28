import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
const store = globalThis as unknown as { __sitechatDb?: Promise<Db> };
export const MIGRATIONS = path.join(process.cwd(), "drizzle");

/** Embedded Postgres for local work and tests. Migrates itself. */
export async function openLocalDb(dataDir?: string): Promise<Db> {
  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ]);
  const db = drizzle(new PGlite(dataDir), { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as Db;
}

async function open(): Promise<Db> {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    const [{ default: postgres }, { drizzle }] = await Promise.all([
      import("postgres"),
      import("drizzle-orm/postgres-js"),
    ]);
    // prepare:false keeps transaction-mode poolers (Neon, Supabase, PgBouncer) working.
    return drizzle(postgres(url, { max: 5, prepare: false, idle_timeout: 20 }), { schema }) as unknown as Db;
  }
  if (process.env.LOCAL_DATABASE === "true") {
    const { mkdirSync } = await import("node:fs");
    const dir = path.join(process.cwd(), ".data", "postgres");
    mkdirSync(dir, { recursive: true });
    return openLocalDb(dir);
  }
  throw new Error("Set DATABASE_URL, or LOCAL_DATABASE=true for local work.");
}

export function getDb(): Promise<Db> {
  store.__sitechatDb ??= open().catch((error) => {
    store.__sitechatDb = undefined;
    throw error;
  });
  return store.__sitechatDb;
}

export function setDbForTests(db: Db) {
  store.__sitechatDb = Promise.resolve(db);
}
