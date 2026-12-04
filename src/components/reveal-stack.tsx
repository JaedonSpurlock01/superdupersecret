"use client";

import { usePathname } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";
import { hasSeenPage } from "@/lib/seen-pages";
import { cn } from "@/lib/utils";

type RevealStackProps = {
  children: React.ReactNode;
  className?: string;
  /** Delay between children that are already on screen at load (ms) */
  delayStep?: number;
};

/**
 * Fades each child up the first time it scrolls into view. Children visible
 * on load stagger in order; ones revealed later by scrolling don't wait.
 * Revealing a child also reveals every child before it, so jumping down the
 * page (End key, anchor link) never leaves hidden sections behind.
 *
 * Coming back to a page already shown in this visit, everything is simply
 * there: the cascade is the page's first entrance, not something to sit
 * through again (see lib/seen-pages.ts).
 */
export function RevealStack({
  children,
  className,
  delayStep = 80,
}: RevealStackProps) {
  const pathname = usePathname();
  const [revealedUpTo, setRevealedUpTo] = useState(() =>
    hasSeenPage(pathname) ? Number.POSITIVE_INFINITY : -1,
  );

  return (
    <div className={cn(className)}>
      {React.Children.toArray(children).map((child, index) => (
        <RevealItem
          key={
            React.isValidElement(child) && child.key != null ? child.key : index
          }
          delay={index * delayStep}
          forceVisible={index <= revealedUpTo}
          onReveal={() => setRevealedUpTo((max) => Math.max(max, index))}
        >
          {child}
        </RevealItem>
      ))}
    </div>
  );
}

function RevealItem({
  children,
  delay,
  forceVisible,
  onReveal,
}: {
  children: React.ReactNode;
  delay: number;
  forceVisible: boolean;
  onReveal: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [appliedDelay, setAppliedDelay] = useState(0);
  const onRevealRef = useRef(onReveal);
  onRevealRef.current = onReveal;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Anything on screen at load joins the initial stagger, even a sliver at
    // the bottom edge that the scroll trigger's margin below would skip.
    const { top, bottom } = el.getBoundingClientRect();
    if (top < window.innerHeight && bottom > 0) {
      setAppliedDelay(delay);
      setInView(true);
      onRevealRef.current();
      return;
    }

    const mountedAt = performance.now();
    const reveal = () => {
      if (performance.now() - mountedAt < 300) setAppliedDelay(delay);
      setInView(true);
      onRevealRef.current();
      disconnect();
    };
    // Reveal once the child crosses a line 12% above the bottom edge, so it
    // animates where it can be seen. The last child can't always get there:
    // at full scroll it sits on the page's bottom padding, which on a tall
    // window is inside that 12%. So a child that is fully on screen reveals
    // too.
    const pastLine = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) reveal();
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    // This one also fires on partial entry, so check the ratio.
    const fullyShown = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio >= 0.99) reveal();
      },
      { threshold: 1 },
    );
    const disconnect = () => {
      pastLine.disconnect();
      fullyShown.disconnect();
    };
    pastLine.observe(el);
    fullyShown.observe(el);
    return disconnect;
  }, [delay]);

  return (
    <div
      ref={ref}
      className="reveal w-full"
      data-inview={inView || forceVisible}
      style={{ "--reveal-delay": `${appliedDelay}ms` } as React.CSSProperties}
    >
      {children}
    </div>
  );
}
