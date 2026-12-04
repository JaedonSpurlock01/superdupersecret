import { NextResponse } from "next/server";
import { devGuestbook, usingDevFallback } from "@/lib/dev-fallback";
import { isValidGuestbookDotId } from "@/lib/guestbook/dots";
import { GUESTBOOK_LIST_MAX } from "@/lib/guestbook/entries";
import { guestbookSelect, toGuestbookJson } from "@/lib/guestbook/serialize";
import {
  GUESTBOOK_MESSAGE_MAX,
  GUESTBOOK_NAME_MAX,
  type GuestbookEntryJson,
  type GuestbookListJson,
} from "@/lib/guestbook/types";
import { isHoldHue, isWallSpot } from "@/lib/guestbook/wall";
import { getPrismaClient } from "@/lib/prisma";

export const runtime = "nodejs";

const NAME_MAX = GUESTBOOK_NAME_MAX;
const MESSAGE_MAX = GUESTBOOK_MESSAGE_MAX;
const DEVICE_ID_MIN = 8;
const DEVICE_ID_MAX = 128;
const LIST_MAX = GUESTBOOK_LIST_MAX;
const toJson = toGuestbookJson;

function isValidDeviceId(id: string): boolean {
  if (id.length < DEVICE_ID_MIN || id.length > DEVICE_ID_MAX) return false;
  return /^[a-zA-Z0-9\-_:]+$/.test(id);
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const deviceId = searchParams.get("deviceId")?.trim() ?? "";

  if (await usingDevFallback()) {
    const body: GuestbookListJson = {
      entries: devGuestbook.list(),
      mine: isValidDeviceId(deviceId) ? devGuestbook.mine(deviceId) : null,
    };
    return NextResponse.json(body);
  }

  const prisma = getPrismaClient();
  if (!prisma) {
    return NextResponse.json(
      { error: "Guestbook is temporarily unavailable." },
      { status: 503 },
    );
  }

  try {
    const minePromise =
      deviceId && isValidDeviceId(deviceId)
        ? prisma.guestbookEntry.findUnique({
            where: { deviceId },
            select: guestbookSelect,
          })
        : Promise.resolve(null);

    const [rows, mineRow] = await Promise.all([
      prisma.guestbookEntry.findMany({
        orderBy: { createdAt: "desc" },
        take: LIST_MAX,
        select: guestbookSelect,
      }),
      minePromise,
    ]);

    const mine: GuestbookEntryJson | null = mineRow ? toJson(mineRow) : null;

    const body: GuestbookListJson = {
      entries: rows.map(toJson),
      mine,
    };
    return NextResponse.json(body);
  } catch (err) {
    console.error("[GET /api/guestbook]", err);
    const dev = process.env.NODE_ENV === "development";
    const detail = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      {
        error: "Could not load guestbook entries.",
        ...(dev ? { detail } : {}),
      },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const o = body as Record<string, unknown>;
  const deviceId = typeof o.deviceId === "string" ? o.deviceId.trim() : "";
  const dotId = typeof o.dotId === "string" ? o.dotId.trim() : "";
  const name = typeof o.name === "string" ? o.name.trim() : "";
  const message = typeof o.message === "string" ? o.message.trim() : "";
  // Both optional: without them the wall picks a colour and a cell.
  const hue = o.hue ?? null;
  const spot = o.spot ?? null;

  if (!isValidDeviceId(deviceId)) {
    return NextResponse.json({ error: "Invalid device id" }, { status: 400 });
  }

  if (!isValidGuestbookDotId(dotId)) {
    return NextResponse.json(
      { error: "Invalid map location" },
      { status: 400 },
    );
  }

  if (name.length < 1 || name.length > NAME_MAX) {
    return NextResponse.json(
      { error: `Name must be 1–${NAME_MAX} characters` },
      { status: 400 },
    );
  }

  if (message.length < 1 || message.length > MESSAGE_MAX) {
    return NextResponse.json(
      { error: `Message must be 1–${MESSAGE_MAX} characters` },
      { status: 400 },
    );
  }

  if (hue !== null && !isHoldHue(hue)) {
    return NextResponse.json({ error: "Invalid hold colour" }, { status: 400 });
  }

  if (spot !== null && !isWallSpot(spot)) {
    return NextResponse.json({ error: "Invalid wall spot" }, { status: 400 });
  }

  const hold = {
    hue,
    spotX: spot?.x ?? null,
    spotY: spot?.y ?? null,
  };

  if (await usingDevFallback()) {
    return NextResponse.json({
      entry: devGuestbook.save(deviceId, { dotId, name, message, ...hold }),
    });
  }

  const prisma = getPrismaClient();
  if (!prisma) {
    return NextResponse.json(
      { error: "Guestbook is temporarily unavailable." },
      { status: 503 },
    );
  }

  try {
    const saved = await prisma.guestbookEntry.upsert({
      where: { deviceId },
      create: {
        deviceId,
        dotId,
        name,
        message,
        ...hold,
      },
      update: {
        dotId,
        name,
        message,
        ...hold,
      },
      select: guestbookSelect,
    });

    return NextResponse.json({ entry: toJson(saved) });
  } catch (err) {
    console.error("[POST /api/guestbook]", err);
    const dev = process.env.NODE_ENV === "development";
    const detail = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      {
        error: "Could not save guestbook entry.",
        ...(dev ? { detail } : {}),
      },
      { status: 500 },
    );
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const deviceId = searchParams.get("deviceId")?.trim() ?? "";

  if (!isValidDeviceId(deviceId)) {
    return NextResponse.json({ error: "Invalid device id" }, { status: 400 });
  }

  if (await usingDevFallback()) {
    devGuestbook.remove(deviceId);
    return NextResponse.json({ ok: true });
  }

  const prisma = getPrismaClient();
  if (!prisma) {
    return NextResponse.json(
      { error: "Guestbook is temporarily unavailable." },
      { status: 503 },
    );
  }

  try {
    await prisma.guestbookEntry.deleteMany({ where: { deviceId } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/guestbook]", err);
    const dev = process.env.NODE_ENV === "development";
    const detail = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      {
        error: "Could not delete guestbook entry.",
        ...(dev ? { detail } : {}),
      },
      { status: 500 },
    );
  }
}
