"use client";

import Image from "next/image";
import {
  type CSSProperties,
  type KeyboardEvent,
  useRef,
  useState,
} from "react";
import {
  BOOK_STATUS_LABEL,
  type Book,
  bookActivityTime,
} from "@/lib/book-utils";
import { cn } from "@/lib/utils";
import { BOOK_COVER_SIZES, useBookSpread, useCoverColor } from "./book-spread";

/**
 * Home page books as spines on a shelf that scrolls sideways. One book always
 * faces out, the first on load. Clicking a spine (or arrowing to it) turns
 * that book out instead; clicking its cover opens it as a spread (see
 * BookSpread), flying from the shelf and back.
 *
 * Each book is a CSS 3D box hinged where spine meets cover. One angle,
 * `--shelf-turn`, drives both faces and the slot's width, so neighbours make
 * room exactly as fast as the book turns. Styles live in globals.css under
 * "Bookshelf".
 */
export function BookShelf({ books }: { books: Book[] }) {
  const spread = useBookSpread(books);
  // One book is always out, starting with the first. Clicking elsewhere
  // leaves it as is.
  const [pulledId, setPulledId] = useState<string | null>(books[0]?.id ?? null);
  const shelfRef = useRef<HTMLUListElement>(null);

  const pulled = books.find((book) => book.id === pulledId) ?? books[0];

  // The shelf is one tab stop: arrow keys move along it, pulling each book
  // out as they land on it.
  const onKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    const index = books.findIndex((book) => book.id === pulled?.id);
    const next = {
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      Home: 0,
      End: books.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const book = books[Math.min(books.length - 1, Math.max(0, next))];
    if (!book || book.id === pulled?.id) return;
    setPulledId(book.id);
    shelfRef.current
      ?.querySelector<HTMLButtonElement>(`[data-book-id="${book.id}"]`)
      ?.focus({ preventScroll: true });
  };

  return (
    <div>
      <ul
        ref={shelfRef}
        className="shelf"
        aria-label="Bookshelf"
        onKeyDown={onKeyDown}
      >
        {books.map((book) => (
          <ShelfBook
            key={book.id}
            book={book}
            pulled={book.id === pulled?.id}
            away={spread.isAway(book.id)}
            cover={spread.coverProps(book.id)}
            onClick={(button) => {
              if (book.id === pulled?.id) spread.open(book.id, button);
              else setPulledId(book.id);
            }}
          />
        ))}
      </ul>

      {pulled && (
        <p
          className="mt-1 flex min-h-6 flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground"
          aria-live="polite"
        >
          <span className="font-semibold tracking-tight text-foreground">
            {pulled.title}
          </span>
          <span>{pulled.author}</span>
          <span aria-hidden="true">·</span>
          <span>{BOOK_STATUS_LABEL[pulled.status]}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={new Date(bookActivityTime(pulled)).toISOString()}>
            {new Date(bookActivityTime(pulled)).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </time>
        </p>
      )}
      {spread.dialog}
    </div>
  );
}

/**
 * A small lean, in degrees, so the row reads as books standing on a shelf
 * rather than a grid. Seeded by id so each book keeps its lean between
 * visits. Kept within ±0.8deg: two neighbours leaning together then close
 * the 6px gap at the top at most, never overlap.
 */
function shelfTilt(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return ((Math.abs(hash) % 17) - 8) / 10;
}

/** Spine thickness at a 220px-tall book, in px. Thick books stay legible. */
function spineWidth(book: Book) {
  if (book.spine?.image && book.spine.aspect) return 220 * book.spine.aspect;
  if (!book.pages) return 26;
  return Math.min(58, Math.max(22, 14 + book.pages * 0.036));
}

function ShelfBook({
  book,
  pulled,
  away,
  cover,
  onClick,
}: {
  book: Book;
  pulled: boolean;
  /** Flying to, open as, or flying back from a spread: hide the spine. */
  away: boolean;
  cover: { className: string; style: CSSProperties };
  onClick: (button: HTMLButtonElement) => void;
}) {
  const coverColor = useCoverColor(book.image);
  const spine = book.spine ?? {};
  const surname = book.author.trim().split(/\s+/).at(-1) ?? book.author;

  return (
    <li
      className="shelf-book"
      data-pulled={pulled || undefined}
      data-rtl={book.rtl || undefined}
      style={
        {
          "--spine-w": `calc(var(--shelf-h) * ${spineWidth(book) / 220})`,
          "--shelf-tilt": `${shelfTilt(book.id)}deg`,
        } as CSSProperties
      }
      onTransitionEnd={(event) => {
        // Once it has turned, make sure the whole cover is in view.
        if (pulled && event.propertyName === "--shelf-turn")
          event.currentTarget.scrollIntoView({
            behavior: "smooth",
            block: "nearest",
            inline: "nearest",
          });
      }}
    >
      <button
        type="button"
        className="shelf-book-turn"
        data-book-id={book.id}
        tabIndex={pulled ? 0 : -1}
        aria-label={
          pulled ? `Open ${book.title}` : `${book.title} by ${book.author}`
        }
        aria-pressed={pulled}
        aria-haspopup={pulled ? "dialog" : undefined}
        onClick={(event) => onClick(event.currentTarget)}
      >
        <span
          className={cn(
            "shelf-spine",
            away && "invisible",
            spine.font === "sans" ? "font-sans" : "font-serif",
          )}
          style={{
            background: spine.background ?? coverColor,
            color: spine.color ?? "#f4f2ec",
          }}
        >
          {spine.image ? (
            <Image
              src={spine.image}
              alt=""
              fill
              sizes="60px"
              className="object-cover"
            />
          ) : (
            <span className="shelf-spine-text" aria-hidden="true">
              <span className="shelf-spine-title">{book.title}</span>
              <span className="shelf-spine-author">{surname}</span>
            </span>
          )}
        </span>
        <span
          className={cn("shelf-cover", cover.className)}
          style={cover.style}
        >
          <Image
            src={book.image}
            alt=""
            fill
            sizes={BOOK_COVER_SIZES}
            className="object-cover"
            draggable={false}
          />
        </span>
      </button>
    </li>
  );
}
