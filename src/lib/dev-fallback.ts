/**
 * Local dev before the local D1 database has its tables. Comments and the
 * guestbook still show on localhost, running on the sample data below, held
 * in memory: nothing here is saved, a restart forgets it, and none of it is
 * used in production.
 *
 * Once the migrations are applied locally (`npm run db:migrate:local`), dev
 * uses the local D1 database instead.
 */

import type { CommentsListJson } from "@/lib/comments/api-types";
import { isDatabaseAvailable } from "@/lib/database-availability";
import { nearestDot, project } from "@/lib/guestbook/map";
import { toGuestbookJson } from "@/lib/guestbook/serialize";
import type { GuestbookEntryJson } from "@/lib/guestbook/types";

export const IS_DEV = process.env.NODE_ENV === "development";

/** True on localhost when the database is missing or has no tables yet. */
export async function usingDevFallback(): Promise<boolean> {
  return IS_DEV && !(await isDatabaseAvailable());
}

const DAY = 86_400_000;

/* Guestbook */

/** name, note, latitude, longitude, days ago. All invented. */
const SAMPLE_NOTES: [string, string, number, number, number][] = [
  [
    "Priya",
    "Found this through the hearing post. Thank you for writing it.",
    12.97,
    77.59,
    1,
  ],
  ["Tomás", "Clean site. The book shelf got me.", 38.72, -9.14, 3],
  ["Hana", "Hello from Tokyo!", 35.68, 139.69, 4],
  [
    "Marcus",
    "We met at the gym in Orlando, you were projecting the purple one in the cave. Send it yet? Site looks great, by the way.",
    28.54,
    -81.38,
    6,
  ],
  ["Ingrid", "Stole your reading list. No regrets.", 59.33, 18.07, 9],
  [
    "Dev",
    "The space mode easter egg took me way too long to find and I am not sorry about the twenty minutes I spent looking for it instead of working.",
    40.71,
    -74.01,
    12,
  ],
  ["Aroha", "Kia ora from the other side of the planet.", -36.85, 174.76, 15],
  ["Luca", "Bel lavoro.", 41.9, 12.5, 19],
  ["Sam", "Came for the projects, stayed for the music.", 51.51, -0.13, 23],
  [
    "Noor",
    "Your writing on hearing loss made me call my dad. Thanks.",
    25.2,
    55.27,
    30,
  ],
  ["Bea", "First!", 39.74, -104.99, 44],
  ["Kwame", "Nice work. Keep climbing.", 6.52, 3.38, 51],
  [
    "Elena",
    "Bookmarking this as a reference for how quiet a portfolio can be.",
    52.52,
    13.4,
    63,
  ],
  ["Jo", "👋", -33.87, 151.21, 80],
];

/** A row as the database would hold it. */
type StoredNote = {
  id: string;
  deviceId: string | null;
  dotId: string;
  name: string;
  message: string;
  hue: number | null;
  spotX: number | null;
  spotY: number | null;
  createdAt: Date;
};

type NoteInput = Pick<
  StoredNote,
  "dotId" | "name" | "message" | "hue" | "spotX" | "spotY"
>;

let notes: StoredNote[] | null = null;

function noteStore(): StoredNote[] {
  if (!notes) {
    const now = Date.now();
    notes = SAMPLE_NOTES.map(([name, message, lat, lng, daysAgo], i) => {
      const at = project(lat, lng);
      return {
        id: `sample-${i}`,
        dotId: nearestDot(at.x, at.y).id,
        name,
        message,
        hue: null,
        spotX: null,
        spotY: null,
        createdAt: new Date(now - daysAgo * DAY),
        deviceId: null,
      };
    });
  }
  return notes;
}

const toJson = toGuestbookJson;

/** The guestbook API, minus the database. Newest first, one note a device. */
export const devGuestbook = {
  list: (): GuestbookEntryJson[] => noteStore().map(toJson),
  mine: (deviceId: string): GuestbookEntryJson | null => {
    const found = noteStore().find((n) => n.deviceId === deviceId);
    return found ? toJson(found) : null;
  },
  save: (deviceId: string, input: NoteInput): GuestbookEntryJson => {
    const store = noteStore();
    const existing = store.find((n) => n.deviceId === deviceId);
    if (existing) {
      Object.assign(existing, input);
      return toJson(existing);
    }
    const created: StoredNote = {
      id: `dev-${Date.now()}`,
      ...input,
      createdAt: new Date(),
      deviceId,
    };
    store.unshift(created);
    return toJson(created);
  },
  remove: (deviceId: string) => {
    notes = noteStore().filter((n) => n.deviceId !== deviceId);
  },
};

/* Comments */

/** The same sample thread on every post. Read-only: posting needs the database. */
export function devComments(): CommentsListJson {
  const now = Date.now();
  const author = (name: string) => ({
    id: `sample-${name.toLowerCase()}`,
    name,
    image: null,
  });
  const ago = (days: number) => new Date(now - days * DAY).toISOString();
  return {
    comments: [
      {
        id: "sample-c1",
        body: "This is **sample data**: the local database has no tables yet, so these comments are made up and posting is switched off. Run `npm run db:migrate:local` to use a real one.",
        createdAt: ago(1),
        pinned: true,
        author: author("Localhost"),
        likeCount: 3,
        likedByMe: false,
        replyCount: 0,
        hiddenReplyCount: 0,
        replies: [],
      },
      {
        id: "sample-c2",
        body: "Really enjoyed this one. The part about the first week stuck with me.\n\nDid you ever write the follow-up?",
        createdAt: ago(4),
        pinned: false,
        author: author("Priya"),
        likeCount: 5,
        likedByMe: false,
        replyCount: 2,
        hiddenReplyCount: 0,
        replies: [
          {
            id: "sample-c2-r1",
            body: "Seconding this. A follow-up would be great.",
            createdAt: ago(3),
            author: author("Marcus"),
            likeCount: 1,
            likedByMe: false,
          },
          {
            id: "sample-c2-r2",
            body: "It's on the list. Probably after the new year.",
            createdAt: ago(2),
            author: author("Jaedon"),
            likeCount: 2,
            likedByMe: false,
          },
        ],
      },
      {
        id: "sample-c3",
        body: "Small thing: the second code block is missing a closing brace.\n\n```ts\nconst ok = true;\n```",
        createdAt: ago(11),
        pinned: false,
        author: author("Ingrid"),
        likeCount: 0,
        likedByMe: false,
        replyCount: 0,
        hiddenReplyCount: 0,
        replies: [],
      },
    ],
  };
}
