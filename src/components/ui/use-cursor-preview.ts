"use client";

import { type PointerEvent, useEffect, useRef, useState } from "react";

/** How far the card sits from the cursor, and from the window's edge. */
const OFFSET = 20;
const EDGE = 8;

/**
 * Tracks which row the mouse is over and moves a preview card after the
 * cursor. The card eases toward its target every frame (written straight to
 * the style, no re-render), flipping to the other side of the cursor near the
 * window's edge. Its height is read from the card, so it may vary. Touch
 * input never shows it.
 */
export function useCursorPreview(width: number) {
  const [active, setActive] = useState<number | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const target = useRef({ x: 0, y: 0 });
  const pos = useRef({ x: 0, y: 0 });
  const frame = useRef(0);
  const last = useRef(0);

  const place = (x: number, y: number) => {
    const card = cardRef.current;
    if (card) card.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  };

  const aim = (clientX: number, clientY: number) => {
    const height = cardRef.current?.offsetHeight ?? 0;
    const right = clientX + OFFSET + width > window.innerWidth - EDGE;
    const below = clientY + OFFSET + height > window.innerHeight - EDGE;
    target.current = {
      x: right ? clientX - OFFSET - width : clientX + OFFSET,
      y: below ? clientY - OFFSET - height : clientY + OFFSET,
    };
  };

  const tick = (now: number) => {
    const dt = Math.min(now - last.current, 64);
    last.current = now;
    // Frame-rate independent ease: covers ~95% of the gap in ~160ms.
    const k = 1 - Math.exp(-dt / 55);
    const p = pos.current;
    const t = target.current;
    p.x += (t.x - p.x) * k;
    p.y += (t.y - p.y) * k;
    place(p.x, p.y);
    if (Math.abs(t.x - p.x) > 0.1 || Math.abs(t.y - p.y) > 0.1) {
      frame.current = requestAnimationFrame(tick);
    } else {
      frame.current = 0;
    }
  };

  const follow = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      pos.current = { ...target.current };
      place(pos.current.x, pos.current.y);
      return;
    }
    if (frame.current) return;
    last.current = performance.now();
    frame.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return {
    active,
    cardRef,
    show: (e: PointerEvent, index: number) => {
      if (e.pointerType !== "mouse") return;
      aim(e.clientX, e.clientY);
      // Appearing: start at the cursor instead of gliding in from the last spot.
      if (active === null) {
        cancelAnimationFrame(frame.current);
        frame.current = 0;
        pos.current = { ...target.current };
        place(pos.current.x, pos.current.y);
      }
      setActive(index);
    },
    move: (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || active === null) return;
      aim(e.clientX, e.clientY);
      follow();
    },
    hide: () => setActive(null),
  };
}
