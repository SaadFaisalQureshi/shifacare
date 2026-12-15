import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Db = PostgresJsDatabase<typeof schema>;
const g = globalThis as unknown as { __scDb?: Db; __scSql?: ReturnType<typeof postgres> };

/** Lazy so importing this module never needs env (tests, type checks). */
export function getDb(): Db {
  if (g.__scDb) return g.__scDb;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  // prepare:false is required for the Supabase transaction pooler (port 6543).
  const client = postgres(url, { prepare: false, max: 5, idle_timeout: 20, connect_timeout: 10 });
  g.__scSql = client;
  g.__scDb = drizzle(client, { schema });
  return g.__scDb;
}

export const db = new Proxy({} as Db, {
  get(_t, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const v = real[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(real) : v;
  },
});

export async function closeDb() {
  await g.__scSql?.end({ timeout: 5 });
  g.__scSql = undefined;
  g.__scDb = undefined;
}
export { schema };
