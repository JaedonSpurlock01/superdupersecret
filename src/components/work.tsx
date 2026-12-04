"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HighlightList } from "@/components/ui/highlight-list";
import { useCursorPreview } from "@/components/ui/use-cursor-preview";
import type { WorkItem } from "@/lib/content-types";
import { work } from "@/lib/data/work";
import { cn } from "@/lib/utils";
import Section from "./section";

/** Detail card width, and the tallest it grows before the text is cut off. */
const CARD_W = 320;
const CARD_MAX_H = 180;

const keyOf = (role: WorkItem) => `${role.company}-${role.position}`;

/**
 * Work as a plain list: logo, company, title, years. Hovering a row with a
 * mouse shows a card with the role's details that trails the cursor, the
 * same way Projects previews its screenshots.
 */
export default function Work() {
  const preview = useCursorPreview(CARD_W);

  return (
    <Section title="WORK">
      <div
        className="mt-8"
        onPointerMove={preview.move}
        onPointerLeave={preview.hide}
      >
        <HighlightList className="flex flex-col gap-5">
          {work.map((role, i) => (
            <li
              key={keyOf(role)}
              onPointerEnter={(e) => preview.show(e, i)}
              className="flex items-center gap-2.5 text-base leading-6"
            >
              <Logo src={role.imageSrc} size={20} />
              <span className="shrink-0 font-semibold">{role.company}</span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {role.position}
              </span>
              <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                {role.date}
              </span>
            </li>
          ))}
        </HighlightList>
      </div>

      <DetailCard active={preview.active} cardRef={preview.cardRef} />
    </Section>
  );
}

/** The dark tile the intro's inline company links use. */
function Logo({ src, size }: { src: string; size: number }) {
  return (
    <span
      className="relative shrink-0 overflow-hidden rounded-[5px] bg-black ring-1 ring-white/10"
      style={{ width: size, height: size }}
    >
      <Image
        src={src}
        alt=""
        fill
        sizes={`${size * 2}px`}
        className={
          src.endsWith(".svg")
            ? "object-contain p-0.5"
            : src.endsWith(".png")
              ? "object-contain p-[2px]"
              : "object-cover"
        }
      />
    </span>
  );
}

/**
 * Every role's details stacked in one card so switching rows is a crossfade.
 * The card takes the height of the role shown, easing between rows, up to
 * CARD_MAX_H. Portaled to <body>: the section sits in a transformed wrapper
 * that would otherwise trap `fixed`.
 */
function DetailCard({
  active,
  cardRef,
}: {
  active: number | null;
  cardRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const boxRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const wasShown = useRef(false);

  // Size the card to the role shown. On first appearance it snaps to size;
  // between rows the height eases along with the crossfade.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box || active === null) {
      wasShown.current = false;
      return;
    }
    const item = itemRefs.current[active];
    if (!item) return;
    box.style.transition = wasShown.current ? "" : "none";
    box.style.height = `${Math.min(item.offsetHeight, CARD_MAX_H)}px`;
    if (!wasShown.current) {
      void box.offsetHeight;
      box.style.transition = "";
    }
    wasShown.current = true;
  }, [active]);

  if (!mounted) return null;

  return createPortal(
    <div
      ref={cardRef}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-50"
      style={{ width: CARD_W }}
    >
      <div
        ref={boxRef}
        className={cn(
          "relative overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-xl shadow-black/10 ring-1 ring-border transition-[opacity,scale,height] ease-(--ease-out) motion-reduce:scale-100",
          active === null
            ? "scale-95 opacity-0 duration-150"
            : "scale-100 opacity-100 duration-200",
        )}
      >
        {work.map((role, i) => (
          <div
            key={keyOf(role)}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            className={cn(
              "absolute inset-x-0 top-0 flex flex-col gap-3 p-4 transition-opacity duration-150 ease-out",
              i === active ? "opacity-100" : "opacity-0",
            )}
          >
            <div className="flex items-center gap-3">
              <Logo src={role.imageSrc} size={32} />
              <div className="min-w-0 leading-5">
                <div className="truncate font-semibold">{role.company}</div>
                <div className="truncate text-sm text-muted-foreground">
                  {role.position} · {role.location}
                </div>
              </div>
            </div>
            <p className="line-clamp-5 text-sm leading-5 text-neutral-700 dark:text-neutral-300">
              {role.description}
            </p>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
