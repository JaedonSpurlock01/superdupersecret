/** A post's date for display, e.g. "Nov 21, 2026" or "November 21, 2026". */
export function formatPostDate(iso: string, month: "short" | "long") {
  return new Date(iso).toLocaleDateString("en-US", {
    month,
    day: "numeric",
    year: "numeric",
    // Dates are stored as UTC midnight; formatting them in the viewer's zone
    // shows the day before in the Americas and breaks hydration.
    timeZone: "UTC",
  });
}
