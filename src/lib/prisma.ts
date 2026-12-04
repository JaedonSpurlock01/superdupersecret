import { env } from "cloudflare:workers";
import { PrismaD1 } from "@prisma/adapter-d1";
import { cache } from "react";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * The client talks to D1 through the Worker's `DB` binding: the production
 * database when deployed, a local copy in .cloudflare/state in dev. There is
 * no connection to open, so a client per server render is cheap; `cache`
 * shares it within one render, and route handlers get a fresh one per call.
 */
const createPrismaClient = cache((): PrismaClient | null => {
  if (!env.DB) return null;
  return new PrismaClient({
    adapter: new PrismaD1(env.DB),
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
});

/**
 * Returns a Prisma client when the D1 binding is present; otherwise null.
 * Does not query until first use.
 */
export function getPrismaClient(): PrismaClient | null {
  return createPrismaClient();
}
