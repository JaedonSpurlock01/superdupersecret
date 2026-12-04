"use client";

import { info } from "@/lib/data/personal";

function scrollToTop() {
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
}

/** One quiet line under a hairline: the copyright, and a way back up. */
export default function Footer() {
  return (
    <footer className="flex items-center justify-between border-t border-border pt-6 text-xs text-muted-foreground">
      {/* The server's year (UTC) and the visitor's can differ around New Year. */}
      <span suppressHydrationWarning>
        © {new Date().getFullYear()} {info.name}
      </span>
      <button
        type="button"
        onClick={scrollToTop}
        className="rounded-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        Back to top ↑
      </button>
    </footer>
  );
}
