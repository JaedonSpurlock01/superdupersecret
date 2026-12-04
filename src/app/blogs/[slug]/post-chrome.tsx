"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { openedFromHome, swipeNavigate } from "@/lib/page-swipe";

/**
 * "← Writings". Swipes back to the home page: through history when the post
 * was opened from there (so the home page comes back where it was scrolled),
 * otherwise to the Writings section.
 */
export function BackToWritings({ slug }: { slug: string }) {
  const router = useRouter();

  return (
    <Link
      href="/#writings"
      onClick={(event) => {
        if (
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        const fromHome = openedFromHome();
        swipeNavigate(
          () => (fromHome ? router.back() : router.push("/#writings")),
          "back",
          () =>
            document.querySelector<HTMLElement>(
              `a[href="/blogs/${CSS.escape(slug)}"]`,
            ),
        );
      }}
      className="group inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground transition-colors duration-150 ease-(--ease-out) hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <span
        aria-hidden="true"
        className="transition-transform duration-150 ease-(--ease-out) group-hover:-translate-x-0.5"
      >
        ←
      </span>
      Writings
    </Link>
  );
}

/** Posts already counted in this page load (Strict Mode mounts twice). */
const counted = new Set<string>();

/** "· 12 views · 3 comments", counting this visit. */
export function PostStats({
  slug,
  viewCount,
  commentCount,
}: {
  slug: string;
  viewCount: number;
  commentCount: number;
}) {
  const [views, setViews] = useState(viewCount);

  useEffect(() => {
    if (counted.has(slug)) return;
    counted.add(slug);
    void fetch("/api/blog/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { viewCount?: number } | null) => {
        if (typeof data?.viewCount === "number") setViews(data.viewCount);
      })
      .catch(() => {});
  }, [slug]);

  return (
    <>
      <span aria-hidden="true">·</span>
      <span>{views === 1 ? "1 view" : `${views} views`}</span>
      <span aria-hidden="true">·</span>
      <button
        type="button"
        onClick={() => {
          const reduce = window.matchMedia(
            "(prefers-reduced-motion: reduce)",
          ).matches;
          document.getElementById("comments")?.scrollIntoView({
            behavior: reduce ? "auto" : "smooth",
            block: "start",
          });
        }}
        className="cursor-pointer underline-offset-2 transition-colors duration-150 hover:text-foreground hover:underline"
      >
        {commentCount === 1 ? "1 comment" : `${commentCount} comments`}
      </button>
    </>
  );
}
