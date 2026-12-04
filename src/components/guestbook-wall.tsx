"use client";

import { useEffect, useId, useRef, useState } from "react";
import { dotById, guessDot, placeNear } from "@/lib/guestbook/map";
import {
  GUESTBOOK_MESSAGE_MAX,
  GUESTBOOK_NAME_MAX,
  type GuestbookEntryJson,
  type GuestbookListJson,
} from "@/lib/guestbook/types";
import {
  HOLD_HUES,
  hash,
  holdHue,
  holdPath,
  holdRadius,
  nearestFreeSpot,
  placeHolds,
  type Spot,
  TNUT,
  WALL,
  WALL_CELLS,
} from "@/lib/guestbook/wall";
import { cn } from "@/lib/utils";
import { GuestbookClimber } from "./guestbook-climber";

/**
 * The guestbook as a spray wall: a training board covered in holds, one set
 * by each visitor. A hold's shape is its note's alone, and longer notes make
 * bigger holds. The wall is the whole interface, with no frame and no
 * buttons: one note shows at a time underneath, and the wall reads itself out,
 * moving to the next hold every few seconds until someone points at one.
 *
 * A dashed hold marks the free spot. That is where a visitor sets theirs,
 * and while they write they can tap the wall to move it.
 *
 * A visitor is one device (an id kept in localStorage) and gets one hold,
 * which they can rewrite or take down. The wall shows the newest notes it
 * has room for, the way a gym strips old holds.
 *
 * Nothing says so, but clicking the lowest hold twice puts a climber on the
 * wall (see GuestbookClimber). Each hold they grab is read out as they go.
 *
 * Styles live in globals.css under "Guestbook".
 */

/** Shared with the presence beacon, so one visitor is one id site-wide. */
const DEVICE_ID_KEY = "presence:clientId";
const NAME_KEY = "guestbook:guestName";

/** How long the wall stays on a hold before moving to the next. */
const LOOP_MS = 5000;
/** Two clicks on a hold this close together count as a double click. */
const DOUBLE_MS = 400;
/** The free spot's hold. It sits on the wall like one but is not a note. */
const OPEN = "open";
const OPEN_SEED = hash(OPEN);
const OPEN_RADIUS = 14;

type Note = {
  id: string;
  name: string;
  message: string;
  /** Nearest known city, or "". */
  place: string;
  dotId: string;
  date: string;
  hue: number;
  spot: Spot | null;
  seed: number;
};

type Hold = Note & { x: number; y: number; r: number; turn: number };

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const toNote = (e: GuestbookEntryJson): Note => {
  const dot = dotById(e.dotId);
  return {
    id: e.id,
    name: e.name,
    message: e.message,
    place: dot ? placeNear(dot) : "",
    dotId: e.dotId,
    date: dateFormat.format(new Date(e.createdAt)),
    hue: holdHue(e.id, e.hue),
    spot: e.spot,
    seed: hash(e.id),
  };
};

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const fill = (hue: number) => `oklch(var(--gb-hold-l) var(--gb-hold-c) ${hue})`;

const storage = {
  get: (key: string) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      window.localStorage.setItem(key, value);
    } catch {}
  },
};

function deviceId() {
  const existing = storage.get(DEVICE_ID_KEY);
  if (existing) return existing;
  const id =
    typeof window.crypto?.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  storage.set(DEVICE_ID_KEY, id);
  return id;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? "Something went wrong.");
  return body;
}

const field =
  "w-full min-w-0 rounded-md bg-foreground/5 px-3 py-2 text-base outline-none transition-colors duration-150 placeholder:text-muted-foreground hover:bg-foreground/[0.07] focus:bg-foreground/[0.07] focus-visible:ring-2 focus-visible:ring-ring/50 sm:text-sm";

const quiet =
  "-mx-2 inline-flex cursor-pointer items-center whitespace-nowrap rounded-md px-2 py-1 text-sm font-medium text-neutral-500 transition-[color,background-color,scale] duration-150 ease-(--ease-out) hover:bg-foreground/5 hover:text-foreground active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 dark:text-neutral-400";

const solid =
  "inline-flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-[background-color,scale,opacity] duration-150 ease-(--ease-out) hover:bg-primary/85 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40";

export function GuestbookWall({
  initialEntries,
}: {
  initialEntries: GuestbookEntryJson[];
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const tnuts = useId();
  const [entries, setEntries] = useState(initialEntries);
  const [mineId, setMineId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  // Setting a hold.
  const [setting, setSetting] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [hue, setHue] = useState<number>(HOLD_HUES[3]);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // What holds the loop still: a pointer or the keyboard on a hold, a hold
  // that was clicked (until a click lands anywhere else), the free spot being
  // looked at, or the wall being off screen.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [inView, setInView] = useState(false);

  // The climber, once someone finds them.
  const [climbing, setClimbing] = useState(false);
  const lastClick = useRef({ id: "", at: 0 });

  const notes = entries.map(toNote);
  const mine = notes.find((note) => note.id === mineId) ?? null;
  const others = notes.filter((note) => note.id !== mineId);

  // The visitor's own spot on the wall: their hold, the draft that follows
  // the form while they write, or the free spot until they have one.
  const stand: Note | null = setting
    ? {
        id: mine?.id ?? OPEN,
        name,
        message,
        place: "",
        dotId: "",
        date: "",
        hue,
        spot,
        seed: mine?.seed ?? OPEN_SEED,
      }
    : mine
      ? mine
      : {
          id: OPEN,
          name: "",
          message: "",
          place: "",
          dotId: "",
          date: "",
          hue,
          spot: null,
          seed: OPEN_SEED,
        };

  // Oldest first, so a hold keeps its cell as newer ones arrive, and the
  // visitor's last, into whatever is left.
  const holds: Hold[] = placeHolds(
    [...others.slice(0, WALL_CELLS - 1).reverse(), stand],
    (note) => note.seed,
    (note) => note.spot,
  ).map(({ item, x, y, turn }) => ({
    ...item,
    x,
    y,
    turn,
    r: item.id === OPEN && !setting ? OPEN_RADIUS : holdRadius(item.message),
  }));
  const openHold = holds.find((hold) => hold.id === OPEN && !setting) ?? null;
  const standHold =
    holds.find((hold) => hold.id === stand.id && hold.seed === stand.seed) ??
    null;

  // Reading order is newest first, whatever order they sit in on the wall.
  const order = holds.filter((hold) => hold.id !== OPEN).reverse();
  const active = order.find((hold) => hold.id === activeId) ?? order[0] ?? null;
  const nextId =
    active && order.length > 1
      ? order[(order.indexOf(active) + 1) % order.length].id
      : null;
  // Where a climb starts: the lowest hold on the wall.
  const startHold = order.reduce<Hold | null>(
    (lowest, hold) => (lowest && lowest.y >= hold.y ? lowest : hold),
    null,
  );

  // The server sent the notes; only this device knows which one is its own.
  useEffect(() => {
    let stale = false;
    request<GuestbookListJson>(
      `/api/guestbook?deviceId=${encodeURIComponent(deviceId())}`,
    )
      .then((data) => {
        if (stale) return;
        setEntries(data.entries);
        setMineId(data.mine?.id ?? null);
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, []);

  const paused =
    setting ||
    hovered ||
    focused ||
    pinned ||
    inviting ||
    confirming ||
    climbing ||
    !inView;
  useEffect(() => {
    if (paused || !nextId) return;
    const timer = window.setTimeout(() => setActiveId(nextId), LOOP_MS);
    return () => window.clearTimeout(timer);
  }, [paused, nextId]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const views = new IntersectionObserver(([entry]) =>
      setInView(entry.isIntersecting),
    );
    views.observe(el);
    return () => views.disconnect();
  }, []);

  // A clicked hold stays put until a click lands on anything but a hold.
  useEffect(() => {
    if (!pinned) return;
    const release = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.("[data-hold]")) setPinned(false);
    };
    document.addEventListener("pointerdown", release);
    return () => document.removeEventListener("pointerdown", release);
  }, [pinned]);

  const start = () => {
    setName(mine?.name ?? storage.get(NAME_KEY) ?? "");
    setMessage(mine?.message ?? "");
    setHue(mine?.hue ?? HOLD_HUES[3]);
    // The hold goes where it already is, or where the free spot was.
    const at = standHold ?? openHold;
    setSpot(mine?.spot ?? (at ? { x: at.x, y: at.y } : null));
    setError(null);
    setConfirming(false);
    setInviting(false);
    setPinned(false);
    setClimbing(false);
    setSetting(true);
  };

  const cancel = () => {
    setSetting(false);
    setError(null);
  };

  const ready = Boolean(name.trim() && message.trim()) && !busy;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const { entry } = await request<{ entry: GuestbookEntryJson }>(
        "/api/guestbook",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deviceId: deviceId(),
            dotId: mine?.dotId || guessDot().id,
            name: name.trim(),
            message: message.trim(),
            hue,
            spot,
          }),
        },
      );
      storage.set(NAME_KEY, entry.name);
      setEntries((prev) => [entry, ...prev.filter((p) => p.id !== entry.id)]);
      setMineId(entry.id);
      setActiveId(entry.id);
      setSetting(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not set it.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!mineId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await request(
        `/api/guestbook?deviceId=${encodeURIComponent(deviceId())}`,
        { method: "DELETE" },
      );
      setEntries((prev) => prev.filter((p) => p.id !== mineId));
      setMineId(null);
      setActiveId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not take it down.");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  /** While writing, a tap moves the hold to the nearest free cell. */
  const moveHold = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!setting) return;
    const box = e.currentTarget.getBoundingClientRect();
    const point = {
      x: ((e.clientX - box.left) / box.width) * WALL.w,
      y: ((e.clientY - box.top) / box.height) * WALL.h,
    };
    const taken = holds.filter((hold) => hold !== standHold);
    const free = nearestFreeSpot(point, taken);
    if (free) setSpot(free);
  };

  return (
    <div ref={rootRef} className="mt-8">
      {/* Moving the hold is a pointer nicety; it already has a spot without it. */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: see above */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: see above */}
      <div
        className={cn("relative", setting && "cursor-crosshair")}
        style={{ aspectRatio: `${WALL.w} / ${WALL.h}` }}
        onClick={moveHold}
      >
        <svg
          viewBox={`0 0 ${WALL.w} ${WALL.h}`}
          aria-hidden="true"
          className="block size-full overflow-visible select-none"
        >
          <pattern
            id={tnuts}
            width={TNUT}
            height={TNUT}
            patternUnits="userSpaceOnUse"
          >
            <circle
              cx={TNUT / 2}
              cy={TNUT / 2}
              r={0.9}
              className="fill-foreground/15"
            />
          </pattern>
          <rect width={WALL.w} height={WALL.h} fill={`url(#${tnuts})`} />

          {holds.map((hold) => {
            const isStand = hold === standHold;
            if (hold.id === OPEN && !setting) {
              return (
                <g key={OPEN} transform={`translate(${hold.x} ${hold.y})`}>
                  <g className="gb-hold gb-open" data-active={inviting}>
                    <path
                      d={holdPath(hold.seed, hold.r)}
                      transform={`rotate(${hold.turn})`}
                      className="gb-open-line"
                    />
                    <path
                      d="M-3.5 0H3.5M0-3.5V3.5"
                      className="gb-open-line gb-open-plus"
                    />
                  </g>
                </g>
              );
            }
            return (
              <g
                // A first hold is drafted as its own element, so once set
                // it screws onto the wall fresh. A rewrite stays put.
                key={setting && isStand && !mine ? "draft" : hold.id}
                transform={`translate(${hold.x} ${hold.y})`}
              >
                <g
                  className="gb-hold"
                  data-active={!setting && hold.id === active?.id}
                  data-new={!setting && hold.id === mineId}
                  data-draft={setting && isStand}
                  data-dim={setting && !isStand}
                >
                  <path
                    d={holdPath(hold.seed, hold.r)}
                    transform={`rotate(${hold.turn})`}
                    fill={fill(hold.hue)}
                    className="gb-hold-shape"
                  />
                  {/* The bolt that holds it to the wall. */}
                  <circle
                    r={Math.max(2, hold.r * 0.13)}
                    className="gb-bolt"
                    strokeWidth={0.75}
                  />
                </g>
              </g>
            );
          })}

          {climbing && !setting && startHold && (
            <GuestbookClimber
              holds={order}
              startId={startHold.id}
              hue={startHold.hue}
              onGrab={setActiveId}
              onDone={() => setClimbing(false)}
            />
          )}
        </svg>

        {/* The holds, for fingers, keyboards and screen readers. */}
        {!setting &&
          holds.map((hold) => {
            const open = hold.id === OPEN;
            return (
              <button
                key={hold.id}
                type="button"
                data-hold
                aria-label={
                  open
                    ? "Set a hold: leave a note on the wall"
                    : `${hold.name}${hold.place ? `, ${hold.place}` : ""}: ${hold.message}`
                }
                aria-pressed={open ? undefined : hold.id === active?.id}
                className="absolute aspect-square -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                style={{
                  left: `${(hold.x / WALL.w) * 100}%`,
                  top: `${(hold.y / WALL.h) * 100}%`,
                  width: `${((hold.r * 2.2) / WALL.w) * 100}%`,
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType !== "mouse") return;
                  if (open) return setInviting(true);
                  setActiveId(hold.id);
                  setHovered(true);
                }}
                onPointerLeave={() =>
                  open ? setInviting(false) : setHovered(false)
                }
                onFocus={() => {
                  if (open) return setInviting(true);
                  setActiveId(hold.id);
                  setFocused(true);
                }}
                onBlur={() => (open ? setInviting(false) : setFocused(false))}
                onClick={() => {
                  if (open) return start();
                  const now = performance.now();
                  const twice =
                    lastClick.current.id === hold.id &&
                    now - lastClick.current.at < DOUBLE_MS;
                  lastClick.current = { id: hold.id, at: twice ? 0 : now };
                  if (
                    twice &&
                    hold.id === startHold?.id &&
                    !climbing &&
                    !prefersReducedMotion()
                  ) {
                    setPinned(false);
                    setClimbing(true);
                    return;
                  }
                  setConfirming(false);
                  // A second click on the hold being read lets it go again.
                  setPinned(!(pinned && hold.id === active?.id));
                  setActiveId(hold.id);
                }}
              />
            );
          })}
      </div>

      {setting ? (
        <form
          onSubmit={send}
          onKeyDown={(e) => {
            if (e.key === "Escape") cancel();
          }}
          className="mt-4"
        >
          <textarea
            // biome-ignore lint/a11y/noAutofocus: the form was just asked for
            autoFocus
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={2}
            maxLength={GUESTBOOK_MESSAGE_MAX}
            placeholder="Leave a note. Longer notes make bigger holds."
            aria-label="Your note"
            className={cn(field, "block resize-none leading-relaxed")}
          />
          <div className="mt-2 flex items-center gap-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={GUESTBOOK_NAME_MAX}
              placeholder="Your name"
              aria-label="Your name"
              autoComplete="given-name"
              className={cn(field, "font-medium placeholder:font-normal")}
            />
            <div
              role="radiogroup"
              aria-label="Hold colour"
              className="flex shrink-0 gap-1.5"
            >
              {HOLD_HUES.map((option, i) => (
                // biome-ignore lint/a11y/useSemanticElements: a swatch, not a form radio
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={hue === option}
                  aria-label={`Colour ${i + 1}`}
                  onClick={() => setHue(option)}
                  className="size-5 cursor-pointer rounded-full outline-offset-2 transition-[scale] duration-150 ease-(--ease-out) hover:scale-110 focus-visible:outline-2 focus-visible:outline-ring aria-checked:outline-2 aria-checked:outline-foreground"
                  style={{ background: fill(option) }}
                />
              ))}
            </div>
          </div>
          <div className="mt-3 flex min-h-8 items-center justify-between gap-3">
            <p
              className={cn(
                "min-w-0 text-xs",
                error ? "text-destructive" : "text-muted-foreground",
              )}
              role={error ? "alert" : undefined}
            >
              {error ?? "Tap the wall to move your hold."}
            </p>
            <div className="flex shrink-0 items-center gap-4">
              <button
                type="button"
                className={quiet}
                disabled={busy}
                onClick={cancel}
              >
                Cancel
              </button>
              <button type="submit" className={solid} disabled={!ready}>
                {busy ? "Setting…" : "Set it"}
              </button>
            </div>
          </div>
        </form>
      ) : (
        // Room for three lines of note, so the page below doesn't shift as
        // the wall moves from hold to hold.
        <div className="mt-4 min-h-24">
          {inviting || !active ? (
            <p key={OPEN} className="gb-caption text-sm text-muted-foreground">
              {active
                ? "The free spot. Set a hold and leave a note."
                : "A bare wall. Set the first hold."}
            </p>
          ) : (
            <div key={active.id} className="gb-caption">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 truncate text-sm">
                  <span
                    aria-hidden="true"
                    className="mr-2 inline-block size-2 rounded-full align-middle"
                    style={{ background: fill(active.hue) }}
                  />
                  <span className="font-medium">{active.name}</span>
                  {active.place && (
                    <span className="ml-1.5 text-muted-foreground">
                      {active.place}
                    </span>
                  )}
                </p>
                <span className="shrink-0 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
                  {active.date}
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed wrap-break-word">
                {active.message}
              </p>
              {/* The only controls a hold has, and only on your own. */}
              {active.id === mineId && (
                <p className="mt-1 flex items-center gap-4">
                  {confirming ? (
                    <>
                      <button
                        type="button"
                        className={quiet}
                        onClick={() => setConfirming(false)}
                      >
                        Keep it
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className={cn(quiet, "text-destructive!")}
                        onClick={remove}
                      >
                        {busy ? "Taking it down…" : "Take it down for good"}
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className={quiet} onClick={start}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className={quiet}
                        onClick={() => setConfirming(true)}
                      >
                        Remove
                      </button>
                    </>
                  )}
                  {error && (
                    <span role="alert" className="text-xs text-destructive">
                      {error}
                    </span>
                  )}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
