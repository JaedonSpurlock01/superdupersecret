/**
 * Page swipe: moving between the home page and a blog post slides the whole
 * page sideways, like pushing a screen onto a stack. Opening a post pushes the
 * page left; the post's back link pulls it back to the right.
 *
 * It's a same-document view transition (the router swaps the page in place)
 * tagged with a type, `page-forward` or `page-back`, that globals.css matches
 * with `:active-view-transition-type()`. The transition holds the old page's
 * snapshot until the new route has committed: <PageSwipeArrival> in the root
 * layout calls `arrive()` when the path changes.
 *
 * Browsers without view transitions or transition types just navigate.
 * The browser's own back and forward buttons are left alone: phones already
 * animate their edge swipe, and a second slide on top of it looks broken.
 */

export type SwipeDirection = "forward" | "back";

/** How long a route may take to commit before the slide is given up. */
const ARRIVAL_TIMEOUT_MS = 2500;

let pendingArrival: (() => void) | null = null;

/** The path a post was opened from, so its back link can return to it. */
let openedFrom: string | null = null;

function canSwipe() {
  return (
    typeof document.startViewTransition === "function" &&
    typeof ViewTransition !== "undefined" &&
    "types" in ViewTransition.prototype
  );
}

/** Called by <PageSwipeArrival> once a new path has rendered. */
export function arrive() {
  pendingArrival?.();
}

/** Whether the post was opened from the home page in this visit. */
export function openedFromHome() {
  return openedFrom === "/";
}

/**
 * Runs `navigate` (a router push or back) inside a page swipe.
 * `focus` picks what keyboard focus moves to once the new page is in.
 */
export function swipeNavigate(
  navigate: () => void,
  direction: SwipeDirection,
  focus?: () => HTMLElement | null,
) {
  if (direction === "forward") openedFrom = window.location.pathname;

  const settleFocus = () => focus?.()?.focus({ preventScroll: true });

  if (!canSwipe()) {
    navigate();
    return;
  }

  const transition = document.startViewTransition({
    update: () =>
      new Promise<void>((resolve, reject) => {
        const done = () => {
          clearTimeout(timer);
          if (pendingArrival === done) pendingArrival = null;
          resolve();
        };
        // A slow route skips the slide rather than freezing the page on the
        // old snapshot; the navigation itself carries on.
        const timer = setTimeout(() => {
          if (pendingArrival === done) pendingArrival = null;
          reject(new Error("The page took too long to swipe in."));
        }, ARRIVAL_TIMEOUT_MS);
        pendingArrival = done;
        navigate();
      }),
    types: [`page-${direction}`],
  });

  // A hidden tab, a timeout or a second swipe skips the animation; the
  // navigation still happens, so there is nothing to handle.
  transition.ready.catch(() => {});
  transition.updateCallbackDone.then(settleFocus, settleFocus);
  transition.finished.catch(() => {});
}
