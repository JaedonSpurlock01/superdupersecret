"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { HighlightList } from "@/components/ui/highlight-list";
import type { BlogListItem } from "@/lib/blog";
import { formatPostDate } from "@/lib/blog-dates";
import { swipeNavigate } from "@/lib/page-swipe";

/** The Writings rows. Opening one swipes the page over to the post. */
export function WritingsList({ posts }: { posts: BlogListItem[] }) {
  const router = useRouter();

  return (
    <HighlightList className="flex flex-col gap-8">
      {posts.map((post) => {
        const href = `/blogs/${post.slug}`;
        return (
          <li key={post.slug}>
            <Link
              href={href}
              onClick={(event) => {
                // New-tab and new-window clicks go through as plain links.
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                )
                  return;
                event.preventDefault();
                swipeNavigate(
                  () => router.push(href),
                  "forward",
                  () => document.getElementById("post-title"),
                );
              }}
              className="group block rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between md:gap-6">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold leading-6 tracking-tight">
                    {post.title}
                  </h2>
                  <p className="line-clamp-2 text-base leading-6 text-muted-foreground">
                    {post.summary}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm leading-6 text-muted-foreground">
                  <time dateTime={post.publishedAt}>
                    {formatPostDate(post.publishedAt, "short")}
                  </time>
                  <span aria-hidden="true">·</span>
                  <span>{post.readingMinutes} min read</span>
                </div>
              </div>
            </Link>
          </li>
        );
      })}
    </HighlightList>
  );
}
