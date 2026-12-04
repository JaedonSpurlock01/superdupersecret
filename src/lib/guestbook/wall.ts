/**
 * The guestbook's spray wall: its size, the colours a hold can be, where
 * each note's hold goes and what shape it is. Shared by the wall and the API
 * that checks what visitors send.
 *
 * The wall is a grid of cells, one hold to a cell. A hold set on the wall
 * keeps the spot its owner tapped (snapped to a free cell); notes left before
 * the wall, and anything without a spot, get a cell from their id.
 */

/** The wall's size, in the units holds are placed in. */
export const WALL = { w: 500, h: 300 } as const;

const COLS = 7;
const ROWS = 4;
const CELL = { w: WALL.w / COLS, h: WALL.h / ROWS };

/** The bolt-hole grid every climbing wall has, in wall units. */
export const TNUT = 25;

/** Holds that fit on the wall. The newest notes get them. */
export const WALL_CELLS = COLS * ROWS;

/** Hold colours, as oklch hues. Lightness and chroma come from the theme. */
export const HOLD_HUES = [25, 70, 150, 235, 300, 350] as const;

export type Spot = { x: number; y: number };

export const isHoldHue = (hue: unknown): hue is number =>
  typeof hue === "number" && (HOLD_HUES as readonly number[]).includes(hue);

/** A spot a hold can sit on: inside the wall, clear of its edges. */
export const isWallSpot = (spot: unknown): spot is Spot => {
  if (typeof spot !== "object" || spot === null) return false;
  const { x, y } = spot as Record<string, unknown>;
  return (
    typeof x === "number" &&
    typeof y === "number" &&
    x >= CELL.w / 2 - 1 &&
    x <= WALL.w - CELL.w / 2 + 1 &&
    y >= CELL.h / 2 - 1 &&
    y <= WALL.h - CELL.h / 2 + 1
  );
};

export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A small seeded random stream (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The colour a note's hold is, given or picked from its id. */
export const holdHue = (id: string, hue: number | null) =>
  hue ?? HOLD_HUES[hash(id) % HOLD_HUES.length];

/** Longer notes make bigger holds. */
export const holdRadius = (message: string) =>
  11 + (Math.min(message.length, 120) / 120) * 11;

/** A lumpy closed curve around the origin: a ring of uneven points, smoothed. */
export function holdPath(seed: number, r: number): string {
  const roll = rng(seed);
  const count = 6 + Math.floor(roll() * 3);
  const points = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (roll() - 0.5) * 0.5;
    const reach = r * (0.78 + roll() * 0.4);
    return [Math.cos(angle) * reach, Math.sin(angle) * reach];
  });
  const at = (i: number) => points[(i + count) % count];
  const n = (v: number) => v.toFixed(1);
  let d = `M${n(at(0)[0])} ${n(at(0)[1])}`;
  for (let i = 0; i < count; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return `${d}Z`;
}

const cellOf = (spot: Spot) =>
  Math.min(ROWS - 1, Math.floor(spot.y / CELL.h)) * COLS +
  Math.min(COLS - 1, Math.floor(spot.x / CELL.w));

const centreOf = (cell: number): Spot => ({
  x: ((cell % COLS) + 0.5) * CELL.w,
  y: (Math.floor(cell / COLS) + 0.5) * CELL.h,
});

/** The first free cell from `start` on, or -1 when the wall is full. */
const probe = (start: number, taken: Set<number>) => {
  for (let k = 0; k < WALL_CELLS; k++) {
    const cell = (start + k) % WALL_CELLS;
    if (!taken.has(cell)) return cell;
  }
  return -1;
};

export type Placed<T> = { item: T; x: number; y: number; turn: number };

/**
 * Where each hold goes. Holds with a spot keep it, unless another got there
 * first; the rest take a free cell picked from their seed, nudged off its
 * centre so the wall doesn't look like a grid. Anything past the wall's
 * cells is left off.
 */
export function placeHolds<T>(
  items: T[],
  seedOf: (item: T) => number,
  spotOf: (item: T) => Spot | null,
): Placed<T>[] {
  const taken = new Set<number>();
  const cells = new Map<T, number>();
  for (const item of items) {
    const spot = spotOf(item);
    if (!spot) continue;
    const cell = cellOf(spot);
    if (taken.has(cell)) continue;
    taken.add(cell);
    cells.set(item, cell);
  }
  const placed: Placed<T>[] = [];
  for (const item of items) {
    const roll = rng(seedOf(item) ^ 0x9e3779b9);
    const turn = Math.round(roll() * 360);
    const own = cells.get(item);
    if (own !== undefined) {
      const spot = spotOf(item) as Spot;
      placed.push({ item, x: spot.x, y: spot.y, turn });
      continue;
    }
    const cell = probe(seedOf(item) % WALL_CELLS, taken);
    if (cell === -1) continue;
    taken.add(cell);
    const centre = centreOf(cell);
    placed.push({
      item,
      x: centre.x + (roll() - 0.5) * CELL.w * 0.28,
      y: centre.y + (roll() - 0.5) * CELL.h * 0.28,
      turn,
    });
  }
  return placed;
}

/** The centre of the free cell nearest a point, or null when none is free. */
export function nearestFreeSpot(point: Spot, taken: Spot[]): Spot | null {
  const used = new Set(taken.map(cellOf));
  let best: Spot | null = null;
  let bestD = Number.POSITIVE_INFINITY;
  for (let cell = 0; cell < WALL_CELLS; cell++) {
    if (used.has(cell)) continue;
    const c = centreOf(cell);
    const d = (c.x - point.x) ** 2 + (c.y - point.y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}
