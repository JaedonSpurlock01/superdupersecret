import { PrismaPg } from "@prisma/adapter-pg";
import { cache } from "react";
import { PrismaClient } from "@/generated/prisma/client";
import { getDatabaseUrl } from "@/lib/database-url";

/**
 * A Worker can't reuse a socket opened by another request, so each request
 * gets its own client. Hyperdrive keeps the real Postgres connections pooled,
 * so opening one here is cheap. `cache` shares the client within one server
 * render; route handlers get a fresh one per call.
 */
const createPrismaClient = cache((): PrismaClient | null => {
  const connectionString = getDatabaseUrl();
  if (!connectionString) return null;

  const adapter = new PrismaPg({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 20_000,
  });
  return new PrismaClient({
    adapter,
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
});

/**
 * Returns a Prisma client when a database is configured; otherwise null.
 * Does not connect until the first query.
 */
export function getPrismaClient(): PrismaClient | null {
  return createPrismaClient();
}
