/**
 * Pages already shown in this visit. A page's entrance (the RevealStack
 * cascade, the hero card's pop-in) plays the first time it opens; coming back
 * to it, by the back link or the browser's back button, it is simply there.
 *
 * A page counts as seen once it is left, so its entrance has finished. The
 * set lives in memory: a full reload starts the visit over.
 */
const seen = new Set<string>();

export function markPageSeen(path: string) {
  seen.add(path);
  // The hero card's keyframes are plain CSS on the home page; this attribute
  // turns them off (see globals.css).
  if (path === "/") document.documentElement.dataset.homeSeen = "";
}

export function hasSeenPage(path: string) {
  return seen.has(path);
}
