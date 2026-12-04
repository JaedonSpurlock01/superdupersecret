import type { GuestbookEntryJson } from "@/lib/guestbook/types";

/** The columns a guestbook note is read with. */
export const guestbookSelect = {
  id: true,
  dotId: true,
  name: true,
  message: true,
  hue: true,
  spotX: true,
  spotY: true,
  createdAt: true,
} as const;

export function toGuestbookJson(row: {
  id: string;
  dotId: string;
  name: string;
  message: string;
  hue: number | null;
  spotX: number | null;
  spotY: number | null;
  createdAt: Date;
}): GuestbookEntryJson {
  return {
    id: row.id,
    dotId: row.dotId,
    name: row.name,
    message: row.message,
    hue: row.hue,
    spot:
      row.spotX === null || row.spotY === null
        ? null
        : { x: row.spotX, y: row.spotY },
    createdAt: row.createdAt.toISOString(),
  };
}
