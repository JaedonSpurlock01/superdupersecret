"use client";

import { LockKeyIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { info } from "@/lib/data/personal";

function scrollToTop() {
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
}

/** One quiet line: the copyright, a key to the admin, and a way back up. */
export default function Footer() {
  return (
    <footer className="flex items-center justify-between pt-6 text-xs text-muted-foreground">
      <div className="flex items-center gap-2">
        {/* The server's year (UTC) and the visitor's can differ around New Year. */}
        <span suppressHydrationWarning>
          © {new Date().getFullYear()} {info.name}
        </span>
        <Link
          href="/admin"
          prefetch={false}
          aria-label="Admin login"
          title="Admin"
          className="rounded-sm p-0.5 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <HugeiconsIcon icon={LockKeyIcon} size={14} strokeWidth={1.75} />
        </Link>
      </div>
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
