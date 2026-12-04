/**
 * The guestbook's hidden climber: someone who gets on the spray wall and
 * climbs it on the holds visitors have set, wherever those happen to be.
 *
 * Two parts. `planClimb` reads the wall and picks a line from the start hold
 * to the highest hold it can get to, as a list of moves. `createClimber` is
 * the body that climbs it: a chest hung from the hands, a spine, and four
 * two-bone limbs. The hands follow the plan. The feet look after themselves,
 * stepping onto holds or the wall's bolt holes whenever the hips get away
 * from them.
 *
 * Holds too far apart to reach between are jumped for. When the wall has no
 * line to the top, the climber jumps for the next hold anyway and comes off.
 *
 * No DOM in here: the body is handed back as points (see GuestbookClimber).
 */

import { TNUT, WALL } from "./wall";

export type Pt = { x: number; y: number };
export type Side = "l" | "r";

/** Where a hold is grabbed, or stood on. */
export type Grip = Pt & { id: string };

export type Step =
  | { kind: "reach"; hand: Side; to: number }
  /** Both hands at once, to a hold out of reach. */
  | { kind: "dyno"; to: number }
  /** A dyno that comes up short. */
  | { kind: "lunge"; to: number }
  | { kind: "top" };

/** The body as drawn. Limbs run from the body out: joint, bend, tip. */
export type Pose = {
  opacity: number;
  head: Pt;
  chest: Pt;
  hip: Pt;
  /** Left, then right. */
  arms: [Pt, Pt, Pt][];
  legs: [Pt, Pt, Pt][];
};

export type Climber = {
  /** Move the body on by `ms`. Null once the climber has left the wall. */
  advance: (ms: number) => Pose | null;
  /** Come off the wall, from wherever they are. */
  drop: () => void;
};

/* The body, in wall units. About a third of the wall tall, as a person is
   next to a real spray wall. */
const ARM = 58;
const LEG = 62;
const SPINE = 36;
export const HEAD_R = 7;
const HEAD_UP = 13.5;
/** Half the width of the shoulders, and of the hips. */
const SHOULDER = 8.5;
const HIP = 5;
/** How far a shoulder rises towards a hand at full stretch. */
const SHRUG = 6;

/** How far the chest hangs from a hand: an arm, not quite straight. */
const HANG = ARM * 0.92;
/** The furthest apart two holds can be with a hand on each. */
const STATIC = HANG * 2 - 1;
/** The furthest a jump goes. */
const DYNO = 155;
/** A hand goes across the body this far before the hands match instead. */
const CROSS = 12;

const FLOOR = WALL.h - 2;
/** The lowest the chest sits: a sit start, hips just off the ground. */
const LOW = FLOOR - SPINE - 8;
/** Wall units per second, per second. */
const GRAVITY = 700;
/** Seconds a foot takes to step. */
const FOOT_STEP = 0.2;

const SIDES: Side[] = ["l", "r"];
const SIGN = { l: -1, r: 1 } as const;
const opposite = (side: Side): Side => (side === "l" ? "r" : "l");

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const mix = (a: Pt, b: Pt, k: number): Pt => ({
  x: a.x + (b.x - a.x) * k,
  y: a.y + (b.y - a.y) * k,
});
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const low = (p: Pt): Pt => ({ x: p.x, y: Math.min(p.y, LOW) });

const inOut = (k: number) =>
  k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
const out = (k: number) => 1 - (1 - k) ** 3;
const outSoft = (k: number) => 1 - (1 - k) ** 2;
const into2 = (k: number) => k * k;

/** `p`, pulled in to within `reach` of `centre`. */
function within(p: Pt, centre: Pt, reach: number): Pt {
  const d = dist(p, centre);
  return d <= reach ? p : mix(centre, p, reach / d);
}

/** The point nearest `p` that every grip can be held from. */
function inReach(p: Pt, grips: Pt[]): Pt {
  let q = p;
  for (let i = 0; i < 16; i++) {
    for (const grip of grips) q = within(q, grip, HANG);
  }
  return q;
}

/** Where the chest hangs with a hand on each grip: as low as the arms let it. */
function hang(a: Pt, b: Pt): Pt {
  const d = dist(a, b);
  if (d < 0.01) return { x: a.x, y: a.y + HANG };
  const [lower, upper] = a.y > b.y ? [a, b] : [b, a];
  const underLower = { x: lower.x, y: lower.y + HANG };
  if (dist(underLower, upper) <= HANG) return underLower;
  const underUpper = { x: upper.x, y: upper.y + HANG };
  if (dist(underUpper, lower) <= HANG) return underUpper;
  // Between the two, where both arms run out together.
  const rise = Math.sqrt(Math.max(0, HANG * HANG - (d / 2) ** 2));
  const mid = mix(a, b, 0.5);
  const nx = (-(b.y - a.y) / d) * rise;
  const ny = ((b.x - a.x) / d) * rise;
  return ny > 0
    ? { x: mid.x + nx, y: mid.y + ny }
    : { x: mid.x - nx, y: mid.y - ny };
}

/**
 * A two-bone limb from `base` to `tip`, both bones the same length. `bend`
 * says which way the joint sticks out and how far (-1 to 1); less than a full
 * bend draws the limb short, as one coming out of the wall looks. A tip out
 * of reach is left behind: the limb points at it, straight.
 */
function limb(base: Pt, tip: Pt, length: number, bend: number): [Pt, Pt, Pt] {
  const d = dist(base, tip) || 0.001;
  const ux = (tip.x - base.x) / d;
  const uy = (tip.y - base.y) / d;
  const reach = Math.min(d, length * 0.999);
  const bone = length / 2;
  const off = Math.sqrt(Math.max(0, bone * bone - (reach / 2) ** 2)) * bend;
  return [
    base,
    {
      x: base.x + (ux * reach) / 2 + uy * off,
      y: base.y + (uy * reach) / 2 - ux * off,
    },
    { x: base.x + ux * reach, y: base.y + uy * reach },
  ];
}

/** A hold is grabbed, and stood on, just above its middle. */
export const gripOf = (hold: {
  id: string;
  x: number;
  y: number;
  r: number;
}): Grip => ({ id: hold.id, x: hold.x, y: hold.y - hold.r * 0.4 });

/**
 * The climb from `start`: the cheapest line of moves to the highest hold that
 * can be got to, short reaches costing least. If a higher hold is left out of
 * reach, the climb ends with a lunge for it; otherwise it tops out.
 */
export function planClimb(grips: Grip[], start: number): Step[] {
  const count = grips.length;
  const cost = new Array<number>(count).fill(Number.POSITIVE_INFINITY);
  const from = new Array<number>(count).fill(-1);
  const reached = new Array<boolean>(count).fill(false);
  cost[start] = 0;
  for (;;) {
    let at = -1;
    for (let i = 0; i < count; i++) {
      if (reached[i] || cost[i] === Number.POSITIVE_INFINITY) continue;
      if (at === -1 || cost[i] < cost[at]) at = i;
    }
    if (at === -1) break;
    reached[at] = true;
    for (let to = 0; to < count; to++) {
      if (reached[to]) continue;
      const d = dist(grips[at], grips[to]);
      let move: number;
      if (d <= STATIC) move = d * d;
      // Nobody jumps downhill.
      else if (d <= DYNO && grips[to].y < grips[at].y + 12) move = 4 * d * d;
      else continue;
      if (cost[at] + move < cost[to]) {
        cost[to] = cost[at] + move;
        from[to] = at;
      }
    }
  }

  let top = start;
  for (let i = 0; i < count; i++) {
    if (reached[i] && grips[i].y < grips[top].y) top = i;
  }
  const line: number[] = [];
  for (let i = top; i !== -1; i = from[i]) line.unshift(i);

  // The nearest hold above the high point that no move gets to.
  let beyond = -1;
  for (let i = 0; i < count; i++) {
    if (reached[i] || grips[i].y > grips[top].y - 8) continue;
    if (
      beyond === -1 ||
      dist(grips[i], grips[top]) < dist(grips[beyond], grips[top])
    ) {
      beyond = i;
    }
  }

  const steps: Step[] = [];
  const on = { l: start, r: start };
  const match = (grip: number) => {
    for (const hand of SIDES) {
      if (on[hand] === grip) continue;
      steps.push({ kind: "reach", hand, to: grip });
      on[hand] = grip;
    }
  };
  for (let k = 1; k < line.length; k++) {
    const here = line[k - 1];
    const to = line[k];
    const dx = grips[to].x - grips[here].x;
    if (dist(grips[here], grips[to]) > STATIC) {
      match(here);
      steps.push({ kind: "dyno", to });
      on.l = to;
      on.r = to;
      continue;
    }
    let hand: Side;
    if (on.l === on.r) {
      hand = dx < 0 ? "l" : "r";
    } else {
      // The hand left behind goes next, unless it would cross the other.
      hand = on.l === here ? "r" : "l";
      if (hand === "r" ? dx < -CROSS : dx > CROSS) {
        match(here);
        hand = opposite(hand);
      }
    }
    steps.push({ kind: "reach", hand, to });
    on[hand] = to;
  }
  match(top);
  steps.push(beyond === -1 ? { kind: "top" } : { kind: "lunge", to: beyond });
  return steps;
}

type Foot = {
  p: Pt;
  from: Pt;
  to: Pt;
  /** How far through a step it is; 1 is planted. */
  k: number;
  /** Off the wall, trailing the hips. */
  free: boolean;
};

/** Something the body does: given the ms since it began, true once done. */
type Act = (ms: number, dt: number) => boolean;

const snap = (v: number) => Math.round((v - TNUT / 2) / TNUT) * TNUT + TNUT / 2;

/**
 * A climber sat under `grips[start]`, about to climb `steps`. `onGrab` hears
 * of each hold as a hand lands on it.
 */
export function createClimber(
  grips: Grip[],
  start: number,
  steps: Step[],
  onGrab: (grip: Grip) => void,
): Climber {
  const todo = [...steps];
  /** Acts wait as thunks, so each reads the body as it is when it begins. */
  const queue: (() => Act)[] = [];
  let act: Act | null = null;
  let elapsed = 0;

  const spot = (grip: number, side: Side): Pt => ({
    x: grips[grip].x + SIGN[side] * 3,
    y: grips[grip].y,
  });

  let chest = low(hang(grips[start], grips[start]));
  /** Where the chest is headed, so the feet can step ahead of it. */
  let goal = chest;
  let look: Pt = grips[start];
  let opacity = 0;
  let resting = true;
  let grounded = false;
  let leaving = false;

  const on: Record<Side, number> = { l: start, r: start };
  const hand: Record<Side, Pt> = { l: spot(start, "l"), r: spot(start, "r") };

  const planted = (p: Pt): Foot => ({ p, from: p, to: p, k: 1, free: false });
  const foot: Record<Side, Foot> = {
    l: planted({ x: chest.x - 15, y: FLOOR }),
    r: planted({ x: chest.x + 15, y: FLOOR }),
  };

  /** The hips hang off the chest, leaning a little towards the feet. */
  const pelvis = (c: Pt): Pt => {
    const lean = clamp(((foot.l.p.x + foot.r.p.x) / 2 - c.x) * 0.3, -9, 9);
    return { x: c.x + lean, y: c.y + Math.sqrt(SPINE * SPINE - lean * lean) };
  };

  /** Somewhere for a foot under these hips: a hold, a bolt hole, the ground. */
  const footing = (hip: Pt, side: Side): Pt => {
    const want = {
      x: clamp(hip.x + SIGN[side] * 15, 4, WALL.w - 4),
      y: Math.min(hip.y + LEG * 0.72, FLOOR),
    };
    if (want.y > FLOOR - TNUT / 2) return { x: want.x, y: FLOOR };
    const other = foot[opposite(side)];
    const taken = other.k < 1 ? other.to : other.p;
    const fits = (p: Pt) =>
      p.y > hip.y + 10 && dist(p, hip) < LEG * 0.9 && dist(p, taken) > 8;
    let best: Pt | null = null;
    let bestD = 24;
    for (const grip of grips) {
      const d = dist(grip, want);
      if (d < bestD && fits(grip)) {
        best = { x: grip.x, y: grip.y };
        bestD = d;
      }
    }
    if (best) return best;
    const nut = { x: snap(want.x), y: snap(want.y) };
    return nut.x > 0 && nut.x < WALL.w && fits(nut) ? nut : want;
  };

  const stepTo = (side: Side, to: Pt) => {
    const f = foot[side];
    f.free = false;
    f.from = f.p;
    f.to = to;
    f.k = 0;
  };

  const feet = (dt: number) => {
    if (grounded) return;
    const hip = pelvis(chest);
    for (const side of SIDES) {
      const f = foot[side];
      const s = SIGN[side];
      if (f.free) {
        // Legs trail a jump, and a fall.
        const ease = 1 - Math.exp(-dt * 10);
        f.p = mix(f.p, { x: hip.x + s * 7, y: hip.y + LEG * 0.9 }, ease);
        continue;
      }
      if (f.k < 1) {
        f.k = Math.min(1, f.k + dt / FOOT_STEP);
        const e = inOut(f.k);
        const lift = Math.sin(Math.PI * e);
        const p = mix(f.from, f.to, e);
        f.p = { x: p.x + s * lift * 3, y: p.y - lift * 5 };
        continue;
      }
      // One foot at a time.
      const other = foot[opposite(side)];
      if (other.k < 1 || other.free) continue;
      const ahead = pelvis(goal);
      const strained =
        dist(f.p, hip) > LEG * 0.9 ||
        dist(f.p, ahead) > LEG * 0.96 ||
        f.p.y < hip.y + 4 ||
        f.p.y < ahead.y;
      const untidy =
        resting && dist(f.p, { x: hip.x + s * 15, y: hip.y + LEG * 0.72 }) > 28;
      if (!strained && !untidy) continue;
      // Towards where the hips are going, but no further than they reach now.
      let to = within(footing(ahead, side), hip, LEG * 0.9);
      if (to.y < hip.y + 4) {
        to = within({ x: to.x, y: hip.y + 4 }, hip, LEG * 0.9);
      }
      if (dist(to, f.p) < 6) continue;
      stepTo(side, to);
    }
  };

  const pose = (): Pose => {
    const hip = pelvis(chest);
    const arms = SIDES.map((side) => {
      const s = SIGN[side];
      const tip = hand[side];
      let shoulder = { x: chest.x + s * SHOULDER, y: chest.y };
      // A hand on a hold stays on it: the shoulder gives what the arm lacks.
      const far = dist(shoulder, tip);
      if (far > ARM * 0.99) {
        shoulder = mix(shoulder, tip, Math.min(far - ARM * 0.99, SHRUG) / far);
      }
      const uy = (tip.y - shoulder.y) / (dist(shoulder, tip) || 1);
      // Elbows out when reaching up, and out again when pressing down.
      return limb(shoulder, tip, ARM, -s * clamp(0.6 - 2 * uy, -1, 1));
    });
    const legs = SIDES.map((side) => {
      const s = SIGN[side];
      // Knees out, like a frog.
      return limb({ x: hip.x + s * HIP, y: hip.y }, foot[side].p, LEG, s);
    });
    return {
      opacity,
      head: {
        x: chest.x + clamp((look.x - chest.x) / 50, -1, 1) * 2.5,
        y: chest.y - HEAD_UP,
      },
      chest,
      hip,
      arms,
      legs,
    };
  };

  const tween =
    (ms: number, run: (k: number) => void, end?: () => void): Act =>
    (t) => {
      const k = Math.min(1, t / Math.max(1, ms));
      run(k);
      if (k < 1) return false;
      end?.();
      return true;
    };

  const wait = (ms: number) =>
    queue.push(() => {
      resting = true;
      goal = chest;
      return tween(ms, () => {});
    });

  /** Move the chest, hands and feet staying where they are. */
  const glide = (to: Pt, ms: (d: number) => number, ease = inOut) =>
    queue.push(() => {
      const body = chest;
      resting = false;
      goal = to;
      return tween(ms(dist(body, to)), (k) => {
        chest = mix(body, to, ease(k));
      });
    });

  const grab = (side: Side, grip: number) => {
    on[side] = grip;
    hand[side] = spot(grip, side);
  };

  /** One hand to a hold: pull up under it, reach, settle. */
  const reach = (side: Side, to: number) => {
    const held = grips[on[opposite(side)]];
    const settle = low(hang(held, grips[to]));
    look = grips[to];
    // As far towards the next hold as both hands allow.
    glide(low(inReach(settle, [grips[on[side]], held])), (d) => 140 + d * 9);
    queue.push(() => {
      const body = chest;
      const leave = hand[side];
      const land = spot(to, side);
      const d = dist(leave, land);
      // The hand swings wide of the body on its way.
      const mid = mix(leave, land, 0.5);
      const away = dist(mid, body) || 1;
      const swing = Math.min(10, d * 0.12);
      on[side] = -1;
      resting = false;
      goal = settle;
      return tween(
        240 + d * 2.4,
        (k) => {
          const e = inOut(k);
          const lift = Math.sin(Math.PI * e) * swing;
          const p = mix(leave, land, e);
          chest = mix(body, settle, e);
          hand[side] = {
            x: p.x + ((mid.x - body.x) / away) * lift,
            y: p.y + ((mid.y - body.y) / away) * lift,
          };
        },
        () => {
          grab(side, to);
          onGrab(grips[to]);
        },
      );
    });
    wait(180);
  };

  /** Let go of everything and come down to the ground, then leave. */
  const fall = () => {
    leaving = true;
    queue.push(() => {
      let speed = 0;
      // Hands start from where the arms really are, not where they aimed.
      const drawn = pose();
      SIDES.forEach((side, i) => {
        on[side] = -1;
        hand[side] = drawn.arms[i][2];
        foot[side].free = true;
        foot[side].k = 1;
      });
      resting = false;
      return (_, dt) => {
        speed += GRAVITY * dt;
        chest = { x: chest.x, y: chest.y + speed * dt };
        goal = chest;
        const ease = 1 - Math.exp(-dt * 9);
        for (const side of SIDES) {
          hand[side] = mix(
            hand[side],
            { x: chest.x + SIGN[side] * 22, y: chest.y - 40 },
            ease,
          );
        }
        return pelvis(chest).y + LEG * 0.8 >= FLOOR;
      };
    });
    /** On the ground: the chest goes to `height`, the hands to `reach`. */
    const stand = (ms: number, height: number, reach: Pt, ease = out) =>
      queue.push(() => {
        const body = chest;
        const to = { x: body.x, y: FLOOR - SPINE - LEG * height };
        const hands = { l: hand.l, r: hand.r };
        return tween(ms, (k) => {
          const e = ease(k);
          chest = mix(body, to, e);
          for (const side of SIDES) {
            hand[side] = mix(
              hands[side],
              { x: chest.x + SIGN[side] * reach.x, y: chest.y + reach.y },
              e,
            );
          }
        });
      });
    queue.push(() => {
      grounded = true;
      for (const side of SIDES) {
        foot[side] = planted({ x: chest.x + SIGN[side] * 10, y: FLOOR });
      }
      return () => true;
    });
    // Knees take the landing, then up.
    stand(150, 0.42, { x: 22, y: 6 });
    stand(360, 0.94, { x: 12, y: 46 }, inOut);
    wait(450);
    queue.push(() =>
      tween(400, (k) => {
        opacity = 1 - k;
      }),
    );
  };

  /** Both hands to a hold out of reach. Without `sticks`, it comes up short. */
  const leap = (to: number, sticks: boolean) => {
    const held = grips[on.l];
    const target = grips[to];
    const caught = low({ x: target.x, y: target.y + HANG * 0.9 });
    look = target;
    // Sink under the hold, then throw.
    glide(low(hang(held, held)), () => 260);
    wait(140);
    queue.push(() => {
      const body = chest;
      const launch = low(inReach(caught, [held]));
      resting = false;
      goal = launch;
      return tween(200, (k) => {
        chest = mix(body, launch, into2(k));
        // The legs push until they are straight, then leave the wall.
        const hip = pelvis(chest);
        for (const side of SIDES) {
          if (dist(foot[side].p, hip) > LEG * 0.97) {
            foot[side].free = true;
            foot[side].k = 1;
          }
        }
      });
    });
    queue.push(() => {
      const body = chest;
      const hands = { l: hand.l, r: hand.r };
      const far = dist(body, caught) || 1;
      const end = sticks
        ? caught
        : mix(body, caught, Math.min(far * 0.6, 75) / far);
      for (const side of SIDES) {
        on[side] = -1;
        foot[side].free = true;
        foot[side].k = 1;
      }
      resting = false;
      goal = end;
      return tween(
        260 + dist(body, end) * 1.6,
        (k) => {
          // Slowing all the way up, as anything thrown does.
          chest = mix(body, end, outSoft(k));
          const e = inOut(Math.min(1, k / 0.85));
          for (const side of SIDES) {
            hand[side] = mix(hands[side], spot(to, side), e);
          }
        },
        () => {
          if (!sticks) return;
          const under = low(hang(target, target));
          for (const side of SIDES) {
            grab(side, to);
            stepTo(side, footing(pelvis(under), side));
          }
          onGrab(target);
        },
      );
    });
    if (!sticks) return fall();
    glide(low(hang(target, target)), () => 240, out);
    wait(260);
  };

  /** The top: one arm up, then drop off. */
  const top = () => {
    wait(350);
    queue.push(() => {
      const leave = hand.r;
      on.r = -1;
      look = { x: chest.x, y: chest.y - 100 };
      return tween(280, (k) => {
        hand.r = mix(leave, { x: chest.x + 42, y: chest.y - 38 }, out(k));
      });
    });
    wait(650);
    fall();
  };

  // Fade in sat under the start hold, and take a moment.
  queue.push(() => {
    onGrab(grips[start]);
    for (const side of SIDES) stepTo(side, footing(pelvis(chest), side));
    return tween(450, (k) => {
      opacity = k;
    });
  });
  wait(500);

  return {
    advance(ms) {
      const step = Math.min(ms, 50);
      if (!act) {
        if (queue.length === 0) {
          const next = todo.shift();
          if (!next) return null;
          if (next.kind === "reach") reach(next.hand, next.to);
          else if (next.kind === "top") top();
          else leap(next.to, next.kind === "dyno");
        }
        act = (queue.shift() as () => Act)();
        elapsed = 0;
      }
      elapsed += step;
      if (act(elapsed, step / 1000)) act = null;
      feet(step / 1000);
      return pose();
    },
    drop() {
      if (leaving) return;
      todo.length = 0;
      queue.length = 0;
      act = null;
      fall();
    },
  };
}
