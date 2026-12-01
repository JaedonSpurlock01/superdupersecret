"use client";

import Image from "next/image";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import {
  BOOK_STATUS_LABEL,
  type Book,
  bookActivityTime,
} from "@/lib/book-utils";
import { cn } from "@/lib/utils";
import { BOOK_COVER_SIZES, useBookSpread, useCoverColor } from "./book-spread";

/**
 * Home page books as spines on a shelf that scrolls sideways. Clicking a
 * spine turns the book to face out; clicking its cover again opens it as a
 * spread (see BookSpread), flying from the shelf and back.
 *
 * Each book is a CSS 3D box hinged where spine meets cover. One angle,
 * `--shelf-turn`, drives both faces and the slot's width, so neighbours make
 * room exactly as fast as the book turns. Styles live in globals.css under
 * "Bookshelf".
 */
export function BookShelf({ books }: { books: Book[] }) {
  const spread = useBookSpread(books);
  const [pulledId, setPulledId] = useState<string | null>(null);
  const shelfRef = useRef<HTMLUListElement>(null);

  // Put the book back on a click elsewhere or Esc. The open spread is a
  // dialog with its own Esc and backdrop, so leave those to it.
  useEffect(() => {
    if (!pulledId) return;
    const dialogOpen = () => document.querySelector("dialog[open]") !== null;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element;
      if (shelfRef.current?.contains(target) || dialogOpen()) return;
      setPulledId(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !dialogOpen()) setPulledId(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [pulledId]);

  const pulled = books.find((book) => book.id === pulledId);

  return (
    <div>
      <ul ref={shelfRef} className="shelf" aria-label="Bookshelf">
        {books.map((book) => (
          <ShelfBook
            key={book.id}
            book={book}
            pulled={book.id === pulledId}
            cover={spread.coverProps(book.id)}
            onClick={(button) => {
              if (book.id === pulledId) spread.open(book.id, button);
              else setPulledId(book.id);
            }}
          />
        ))}
      </ul>

      <p
        className="mt-1 flex min-h-6 flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground"
        aria-live="polite"
      >
        {pulled ? (
          <>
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
          </>
        ) : (
          "Pick a spine to pull it out, then click the cover to open it."
        )}
      </p>
      {spread.dialog}
    </div>
  );
}

/** Spine thickness at a 220px-tall book, in px. Thick books stay legible. */
function spineWidth(book: Book) {
  if (!book.pages) return 26;
  return Math.min(58, Math.max(22, 14 + book.pages * 0.036));
}

function ShelfBook({
  book,
  pulled,
  cover,
  onClick,
}: {
  book: Book;
  pulled: boolean;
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
      style={
        {
          "--spine-w": `calc(var(--shelf-h) * ${spineWidth(book) / 220})`,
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
            spine.font === "sans" ? "font-sans" : "font-serif",
          )}
          style={{
            background: spine.background ?? coverColor,
            color: spine.color ?? "var(--paper)",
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
