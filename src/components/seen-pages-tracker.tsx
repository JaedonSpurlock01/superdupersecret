"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";
import { markPageSeen } from "@/lib/seen-pages";

/** Marks each page as seen as it is left (see lib/seen-pages.ts). */
export function SeenPagesTracker() {
  const pathname = usePathname();
  useLayoutEffect(() => () => markPageSeen(pathname), [pathname]);
  return null;
}
