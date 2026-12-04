import { env } from "cloudflare:workers";

/**
 * The Postgres connection string for this request, or null when no database
 * is configured. On Cloudflare it comes from the Hyperdrive binding, which
 * points at the Neon database in production and at DATABASE_URL in local dev.
 */
export function getDatabaseUrl(): string | null {
  const connectionString = env.HYPERDRIVE?.connectionString.trim();
  if (!connectionString) return null;
  if (
    /\/\/johndoe:/i.test(connectionString) ||
    /:randompassword@/i.test(connectionString)
  ) {
    return null;
  }
  return connectionString;
}

/** True when a usable database connection string is available. */
export function isDatabaseUrlConfigured(): boolean {
  return getDatabaseUrl() !== null;
}
