"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";
import { arrive } from "@/lib/page-swipe";

/**
 * Tells a running page swipe that the new route has rendered, so the view
 * transition can take its "after" snapshot (see lib/page-swipe.ts). A layout
 * effect, so the new page is in the DOM but not yet painted.
 */
export function PageSwipeArrival() {
  const pathname = usePathname();
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on every path change
  useLayoutEffect(() => {
    arrive();
  }, [pathname]);
  return null;
}
