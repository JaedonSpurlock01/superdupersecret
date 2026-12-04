import { isDatabaseAvailable } from "@/lib/database-availability";
import { devGuestbook, IS_DEV } from "@/lib/dev-fallback";
import { guestbookSelect, toGuestbookJson } from "@/lib/guestbook/serialize";
import type { GuestbookEntryJson } from "@/lib/guestbook/types";
import { getPrismaClient } from "@/lib/prisma";

/** Cap list size to bound read cost and payload size. */
export const GUESTBOOK_LIST_MAX = 2000;

/**
 * Every entry, newest first, or null when the database can't be reached.
 * Localhost without a database gets sample entries (see lib/dev-fallback).
 */
export async function getGuestbookEntries(): Promise<
  GuestbookEntryJson[] | null
> {
  if (!(await isDatabaseAvailable())) {
    return IS_DEV ? devGuestbook.list() : null;
  }
  const prisma = getPrismaClient();
  if (!prisma) return null;
  try {
    const rows = await prisma.guestbookEntry.findMany({
      orderBy: { createdAt: "desc" },
      take: GUESTBOOK_LIST_MAX,
      select: guestbookSelect,
    });
    return rows.map(toGuestbookJson);
  } catch (err) {
    console.error("[getGuestbookEntries]", err);
    return null;
  }
}
