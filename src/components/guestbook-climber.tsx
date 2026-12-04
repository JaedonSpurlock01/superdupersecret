"use client";

import { useEffect, useRef } from "react";
import {
  type Climber,
  createClimber,
  gripOf,
  HEAD_R,
  type Pose,
  type Pt,
  planClimb,
} from "@/lib/guestbook/climber";

/**
 * The guestbook wall's secret: a climber who gets on at the lowest hold and
 * climbs whatever line the visitors' holds make (see lib/guestbook/climber
 * for the route and the body). Drawn inside the wall's own svg, in its units.
 *
 * Seen from behind, as anyone on a wall is: a beanie, a shirt the colour of
 * the hold they started on, a chalk bag at the small of the back. The limbs
 * are thick strokes along the body's bones, and the whole figure is drawn
 * twice, once wider in the page's colour, so it stands clear of the holds.
 *
 * It climbs the wall as it stood when it got on. If the holds change under
 * it, it comes off.
 *
 * Styles live in globals.css under "Guestbook".
 */

type WallHold = { id: string; x: number; y: number; r: number };

/** The stroked parts, back to front: arms reach into the wall, so the
    torso sits over them. */
const PARTS = [
  "legs",
  "shoes",
  "arms",
  "sleeves",
  "hands",
  "hips",
  "torso",
  "neck",
] as const;
type Part = (typeof PARTS)[number];

const line = (...points: Pt[]) =>
  points
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join("");

const along = (a: Pt, b: Pt, k: number): Pt => ({
  x: a.x + (b.x - a.x) * k,
  y: a.y + (b.y - a.y) * k,
});

/** Each part's path for a pose. */
function draw({ chest, hip, head, arms, legs }: Pose): Record<Part, string> {
  const side = (i: number) => (i ? 1 : -1);
  return {
    // Trousers stop at the ankle; the shoe is the rest of the way.
    legs: legs
      .map(([top, knee, foot]) => line(top, knee, along(knee, foot, 0.9)))
      .join(""),
    // Toes turned out, as they are on a wall.
    shoes: legs
      .map(([, , foot], i) =>
        line(
          { x: foot.x - side(i) * 1.5, y: foot.y - 1.5 },
          { x: foot.x + side(i) * 4.5, y: foot.y - 1.5 },
        ),
      )
      .join(""),
    arms: arms.map((arm) => line(...arm)).join(""),
    sleeves: arms
      .map(([shoulder, elbow]) => line(shoulder, along(shoulder, elbow, 0.5)))
      .join(""),
    // A dot each: a line of no length, with round ends.
    hands: arms.map(([, , hand]) => line(hand, hand)).join(""),
    hips: line({ x: hip.x - 5, y: hip.y }, { x: hip.x + 5, y: hip.y }),
    torso: `${line(
      arms[0][0],
      arms[1][0],
      { x: hip.x + 6, y: hip.y - 2 },
      { x: hip.x - 6, y: hip.y - 2 },
    )}Z`,
    neck: line(chest, head),
  };
}

/** The beanie: a dome over the top of the head, and its turned-up brim. */
const DOME = HEAD_R + 0.7;
const BEANIE = `M${-DOME} 0.5A${DOME} ${DOME} 0 0 1 ${DOME} 0.5Z`;
const BRIM = `M${-DOME} 0.5H${DOME}`;

export function GuestbookClimber({
  holds,
  startId,
  hue,
  onGrab,
  onDone,
}: {
  holds: WallHold[];
  /** The hold it starts sat under. */
  startId: string;
  /** That hold's colour, which the shirt takes. */
  hue: number;
  /** Each hold, as a hand lands on it. */
  onGrab: (id: string) => void;
  /** It has left the wall. */
  onDone: () => void;
}) {
  const groupRef = useRef<SVGGElement>(null);
  /** Every element a frame moves: paths get a `d`, groups a `transform`. */
  const paths = useRef<[Part, SVGPathElement][]>([]);
  const heads = useRef<SVGGElement[]>([]);
  const bagRef = useRef<SVGGElement>(null);
  const climberRef = useRef<Climber | null>(null);

  // The wall re-renders as the climb goes; the climb reads the latest props
  // without starting over.
  const live = useRef({ holds, startId, onGrab, onDone });
  useEffect(() => {
    live.current = { holds, startId, onGrab, onDone };
  });

  useEffect(() => {
    const { holds, startId } = live.current;
    const grips = holds.map(gripOf);
    const start = grips.findIndex((grip) => grip.id === startId);
    if (start === -1) {
      live.current.onDone();
      return;
    }
    const climber = createClimber(
      grips,
      start,
      planClimb(grips, start),
      (grip) => live.current.onGrab(grip.id),
    );
    climberRef.current = climber;

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const pose = climber.advance(now - last);
      last = now;
      if (!pose) {
        live.current.onDone();
        return;
      }
      const d = draw(pose);
      const at = (p: Pt) => `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`;
      groupRef.current?.setAttribute("opacity", pose.opacity.toFixed(2));
      for (const [part, path] of paths.current) path.setAttribute("d", d[part]);
      for (const head of heads.current) {
        head.setAttribute("transform", at(pose.head));
      }
      bagRef.current?.setAttribute("transform", at(pose.hip));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      climberRef.current = null;
    };
  }, []);

  // A hold set, moved or stripped mid-climb.
  const wall = holds
    .map((hold) => `${hold.id}:${Math.round(hold.x)}:${Math.round(hold.y)}`)
    .join(" ");
  const climbed = useRef(wall);
  useEffect(() => {
    if (climbed.current === wall) return;
    climbed.current = wall;
    climberRef.current?.drop();
  }, [wall]);

  const keep =
    (list: { current: SVGGElement[] }) => (el: SVGGElement | null) => {
      if (el) list.current.push(el);
      return () => {
        list.current = list.current.filter((kept) => kept !== el);
      };
    };
  const body = PARTS.map((part) => (
    <path
      key={part}
      ref={(el) => {
        if (el) paths.current.push([part, el]);
        return () => {
          paths.current = paths.current.filter(([, kept]) => kept !== el);
        };
      }}
      className={`gb-climber-${part}`}
    />
  ));

  return (
    <g
      ref={groupRef}
      className="gb-climber"
      opacity={0}
      style={{ "--gb-climber-hue": hue } as React.CSSProperties}
    >
      {/* The same figure, wider and in the page's colour. */}
      <g className="gb-climber-halo">
        {body}
        <g ref={keep(heads)}>
          <circle r={DOME} />
        </g>
      </g>
      <g>
        {body}
        {/* Hangs straight down from the waist, whatever the spine does. */}
        <g ref={bagRef}>
          <rect
            x={-3.5}
            y={-1.5}
            width={7}
            height={9}
            rx={2.6}
            className="gb-climber-bag"
          />
          <path d="M-3 -1.2H3" className="gb-climber-chalk" />
        </g>
        <g ref={keep(heads)}>
          <circle r={HEAD_R} className="gb-climber-head" />
          <path d={BEANIE} className="gb-climber-beanie" />
          <path d={BRIM} className="gb-climber-brim" />
        </g>
      </g>
    </g>
  );
}
