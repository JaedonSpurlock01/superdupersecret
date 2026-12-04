export type BookStatus = "reading" | "finished" | "want_to_read";

export type Book = {
  id: string;
  title: string;
  author: string;
  image: string;
  status: BookStatus;
  summary?: string;
  addedAt: string;
  updatedAt?: string;
  /** Page count; sets how thick the spine is on the shelf. */
  pages?: number;
  /** How the spine looks on the shelf. Unset, it takes the cover's colour. */
  spine?: BookSpine;
  /**
   * Bound on the right and read right to left, as manga are: it turns out on
   * the shelf and opens as a spread the other way round.
   */
  rtl?: boolean;
};

export type BookSpine = {
  /** A photo of the real spine; replaces the drawn one. */
  image?: string;
  /** The photo's width ÷ height, so the spine keeps its real proportions. */
  aspect?: number;
  background?: string;
  color?: string;
  font?: "serif" | "sans";
};

export const BOOK_STATUS_LABEL: Record<BookStatus, string> = {
  reading: "Reading",
  finished: "Finished",
  want_to_read: "Want to read",
};

export function bookActivityTime(book: Book): number {
  const added = new Date(book.addedAt).getTime();
  const updated = book.updatedAt ? new Date(book.updatedAt).getTime() : 0;
  return Math.max(added, updated);
}
