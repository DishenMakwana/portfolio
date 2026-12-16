import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// Use a placeholder URL during build time if DATABASE_URL is not set
const databaseUrl =
  process.env.DATABASE_URL ||
  "postgresql://placeholder:placeholder@localhost:5432/placeholder";

declare global {
  var __dbPool: Pool | undefined;
}

const pool =
  globalThis.__dbPool ??
  new Pool({
    connectionString: databaseUrl,
    min: 4,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    statement_timeout: 10000,
    allowExitOnIdle: true,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
    ssl:
      databaseUrl.includes("localhost") ||
      databaseUrl.includes("127.0.0.1") ||
      databaseUrl.includes("host.docker.internal")
        ? false
        : { rejectUnauthorized: false },
  });

if (pool.listenerCount("error") === 0) {
  pool.on("error", (err) => {
    console.error("[PostgreSQL Pool Error]", err);
  });
}

globalThis.__dbPool = pool;

export const db = drizzle(pool, {
  schema,
  logger: process.env.LOGGING === "true",
});
