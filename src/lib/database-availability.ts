import { getPrismaClient } from "@/lib/prisma";

const TTL_MS = 60_000;
const HEALTH_TIMEOUT_MS = 5_000;

type CacheEntry = { checkedAt: number; ok: boolean };

let cache: CacheEntry | null = null;

/**
 * Whether the app can use the database for comments, guestbook, and view
 * counts. The check reads a real table, so a local D1 that hasn't had its
 * migrations applied counts as unavailable (and localhost shows sample data).
 * Result is cached briefly to avoid hammering the DB on every request.
 */
export async function isDatabaseAvailable(): Promise<boolean> {
  const now = Date.now();
  if (cache && now - cache.checkedAt < TTL_MS) {
    return cache.ok;
  }

  const prisma = getPrismaClient();
  if (!prisma) {
    cache = { checkedAt: now, ok: false };
    return false;
  }

  try {
    await Promise.race([
      prisma.blogPostView.findFirst({ select: { postSlug: true } }),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("timeout")), HEALTH_TIMEOUT_MS);
      }),
    ]);
    cache = { checkedAt: now, ok: true };
    return true;
  } catch {
    cache = { checkedAt: now, ok: false };
    return false;
  }
}
