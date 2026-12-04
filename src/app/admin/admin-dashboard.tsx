"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { AdminBlogListItem } from "@/lib/admin/blog-admin";
import { formatPostDate } from "@/lib/blog-dates";
import { BOOK_STATUS_LABEL, type Book } from "@/lib/book-utils";
import type { WorkItem } from "@/lib/content-types";
import { cn } from "@/lib/utils";
import { useBlog, useBooks, useWork } from "./admin-data";
import { BlogMetaForm, BookForm, StatusDot, WorkForm } from "./admin-forms";
import { BlogBodyEditor } from "./blog-editor";
import {
  AdminProvider,
  inputClass,
  PreviewImage,
  SaveBar,
  type StoreMode,
  ui,
  useAdmin,
} from "./shared";

/**
 * The admin as a workbench: sections on the left, the section's items in the
 * middle, the selected item's form on the right, and a save bar for the
 * section underneath. Below `lg` the sections move to a top bar; below `md`
 * the list and the form take turns.
 */

type Section = "books" | "work" | "blog";
const SECTIONS: { id: Section; label: string }[] = [
  { id: "books", label: "Books" },
  { id: "work", label: "Experience" },
  { id: "blog", label: "Blog" },
];

type Initial = {
  books: Book[];
  work: WorkItem[];
  blogs: AdminBlogListItem[];
};

export function AdminDashboard({
  mode,
  initial,
}: {
  mode: StoreMode;
  initial: Initial;
}) {
  return (
    <AdminProvider mode={mode}>
      <Workbench initial={initial} />
    </AdminProvider>
  );
}

function Workbench({ initial }: { initial: Initial }) {
  const { mode } = useAdmin();
  const books = useBooks(initial.books);
  const work = useWork(initial.work);
  const blog = useBlog(initial.blogs);

  const [section, setSection] = useState<Section>("books");
  const [bookId, setBookId] = useState<string | null>(
    initial.books[0]?.id ?? null,
  );
  const [workIndex, setWorkIndex] = useState<number | null>(
    initial.work.length ? 0 : null,
  );
  const [query, setQuery] = useState("");
  /** Narrow screens only: the form is showing in place of the list. */
  const [showDetail, setShowDetail] = useState(false);

  const anyDirty = books.dirty || work.dirty || blog.dirty;

  useEffect(() => {
    const fromHash = window.location.hash.slice(1);
    if (SECTIONS.some((s) => s.id === fromHash))
      setSection(fromHash as Section);
  }, []);

  useEffect(() => {
    if (!anyDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyDirty]);

  const selectSection = (id: Section) => {
    setSection(id);
    setQuery("");
    setShowDetail(false);
    window.history.replaceState(null, "", `#${id}`);
  };

  const logout = async () => {
    if (anyDirty && !window.confirm("Log out and lose unsaved changes?"))
      return;
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/";
  };

  const addNew = () => {
    setQuery("");
    if (section === "books") setBookId(books.add());
    if (section === "work") {
      work.add();
      setWorkIndex(0);
    }
    if (section === "blog") blog.startNew();
    setShowDetail(true);
  };

  const counts: Record<Section, number> = {
    books: books.draft.length,
    work: work.draft.length,
    blog: blog.posts.length,
  };
  const dirty: Record<Section, boolean> = {
    books: books.dirty,
    work: work.dirty,
    blog: blog.dirty,
  };

  const q = query.trim().toLowerCase();
  const book = books.draft.find((b) => b.id === bookId) ?? null;
  const item = workIndex !== null ? (work.draft[workIndex] ?? null) : null;
  const store = section === "books" ? books : section === "work" ? work : blog;

  const modeNote =
    mode === "none"
      ? "Read-only: GitHub isn't set up, so saving is off."
      : "Saves commit to GitHub and go live after the redeploy.";

  return (
    <div className="flex h-dvh flex-col overflow-hidden text-sm lg:flex-row">
      {/* Sections: a rail on wide screens, a top bar otherwise. */}
      <aside
        className={cn(
          "flex shrink-0 flex-wrap items-center gap-1 border-b px-3 py-2 lg:w-52 lg:flex-nowrap lg:flex-col lg:items-stretch lg:border-r lg:border-b-0 lg:p-3",
          ui.divider,
        )}
      >
        <a
          href="/"
          className="mr-2 px-2 py-1.5 font-semibold whitespace-nowrap lg:mr-0 lg:mb-4"
          title="Back to the site"
        >
          Site admin
        </a>
        <nav
          className="order-last flex w-full gap-0.5 sm:order-none sm:w-auto lg:flex-col"
          aria-label="Sections"
        >
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => selectSection(s.id)}
              aria-current={section === s.id ? "page" : undefined}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-lg px-2.5 py-1.5 text-left whitespace-nowrap transition-colors sm:flex-none lg:justify-start",
                section === s.id
                  ? cn(ui.selected, "font-medium")
                  : cn(ui.muted, ui.hover),
              )}
            >
              {s.label}
              {dirty[s.id] && (
                <span
                  className="size-1.5 rounded-full bg-amber-400"
                  title="Unsaved changes"
                />
              )}
              <span
                className={cn(
                  "hidden text-xs tabular-nums lg:ml-auto lg:inline",
                  ui.faint,
                )}
              >
                {counts[s.id]}
              </span>
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:mt-auto lg:ml-0 lg:flex-col lg:items-stretch">
          <p
            className={cn(
              "hidden rounded-lg px-2.5 py-2 text-xs leading-relaxed lg:block",
              mode === "none"
                ? "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : ui.muted,
            )}
          >
            {modeNote}
          </p>
          {mode === "none" && (
            <span
              className="rounded-full bg-amber-500/10 px-2.5 py-1 text-xs whitespace-nowrap text-amber-700 lg:hidden dark:text-amber-300"
              title={modeNote}
            >
              Read-only
            </span>
          )}
          <Button
            variant="ghost"
            size="lg"
            className="lg:justify-start"
            onClick={() => void logout()}
          >
            Log out
          </Button>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1">
          {/* Items */}
          <div
            className={cn(
              "w-full min-w-0 flex-col border-r md:flex md:w-72 md:shrink-0",
              ui.divider,
              showDetail ? "hidden" : "flex",
            )}
          >
            <div
              className={cn("flex items-center gap-2 border-b p-3", ui.divider)}
            >
              <input
                type="search"
                aria-label="Search"
                className={cn(inputClass, "py-1.5")}
                placeholder="Search…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Button size="lg" onClick={addNew}>
                New
              </Button>
            </div>
            <ul className="flex-1 overflow-y-auto p-1.5">
              {section === "books" &&
                books.draft
                  .filter((b) =>
                    `${b.title} ${b.author}`.toLowerCase().includes(q),
                  )
                  .map((b) => (
                    <ListRow
                      key={b.id}
                      selected={bookId === b.id}
                      onSelect={() => {
                        setBookId(b.id);
                        setShowDetail(true);
                      }}
                      media={
                        <PreviewImage
                          key={b.image}
                          src={b.image}
                          alt=""
                          className="h-11 w-[30px] shrink-0 rounded-[3px]"
                        />
                      }
                      title={b.title || "Untitled book"}
                      subtitle={
                        <>
                          <StatusDot status={b.status} />
                          <span className="truncate">
                            {BOOK_STATUS_LABEL[b.status]} ·{" "}
                            {b.author || "No author"}
                          </span>
                        </>
                      }
                    />
                  ))}

              {section === "work" &&
                work.draft.map((w, i) =>
                  `${w.position} ${w.company}`.toLowerCase().includes(q) ? (
                    <ListRow
                      // biome-ignore lint/suspicious/noArrayIndexKey: entries have no stable id and can repeat company/position
                      key={i}
                      selected={workIndex === i}
                      onSelect={() => {
                        setWorkIndex(i);
                        setShowDetail(true);
                      }}
                      media={
                        <PreviewImage
                          key={w.imageSrc}
                          src={w.imageSrc}
                          alt=""
                          className="size-9 shrink-0 rounded-md object-contain"
                        />
                      }
                      title={w.position || "New role"}
                      subtitle={
                        <span className="truncate">
                          {w.company || "Company"} · {w.date || "Dates"}
                        </span>
                      }
                      actions={
                        !q && (
                          <>
                            <Button
                              variant="outline"
                              size="icon-sm"
                              aria-label="Move up"
                              disabled={i === 0}
                              onClick={() => {
                                work.move(i, i - 1);
                                if (workIndex === i) setWorkIndex(i - 1);
                                else if (workIndex === i - 1) setWorkIndex(i);
                              }}
                            >
                              ↑
                            </Button>
                            <Button
                              variant="outline"
                              size="icon-sm"
                              aria-label="Move down"
                              disabled={i === work.draft.length - 1}
                              onClick={() => {
                                work.move(i, i + 1);
                                if (workIndex === i) setWorkIndex(i + 1);
                                else if (workIndex === i + 1) setWorkIndex(i);
                              }}
                            >
                              ↓
                            </Button>
                          </>
                        )
                      }
                    />
                  ) : null,
                )}

              {section === "blog" &&
                blog.posts
                  .filter((p) =>
                    `${p.title} ${p.slug}`.toLowerCase().includes(q),
                  )
                  .map((p) => (
                    <ListRow
                      key={p.slug}
                      selected={blog.editing === p.slug}
                      disabled={blog.loading}
                      onSelect={() => {
                        void blog.open(p.slug);
                        setShowDetail(true);
                      }}
                      title={p.title}
                      subtitle={
                        <span className="flex min-w-0 items-center gap-1.5">
                          {!p.published && (
                            <span className="flex shrink-0 items-center gap-1 text-amber-600 dark:text-amber-400">
                              <span className="size-1.5 rounded-full bg-amber-400" />
                              Draft ·
                            </span>
                          )}
                          <span className="truncate">
                            {p.published &&
                              `${formatPostDate(p.publishedAt, "short")} · `}
                            /blogs/{p.slug}
                          </span>
                        </span>
                      }
                    />
                  ))}

              {counts[section] === 0 && (
                <li className={cn("p-6 text-center text-xs", ui.faint)}>
                  Nothing here yet.
                </li>
              )}
            </ul>
            {section === "work" && (
              <p className={cn("border-t p-3 text-xs", ui.divider, ui.faint)}>
                This is the order on the home page. Hover a row to move it.
              </p>
            )}
          </div>

          {/* Selected item */}
          <main
            className={cn(
              "min-w-0 flex-1 flex-col md:flex",
              showDetail ? "flex" : "hidden",
            )}
          >
            {section === "books" &&
              (book ? (
                <Detail
                  title={book.title || "Untitled book"}
                  onBack={() => setShowDetail(false)}
                  onDelete={() => {
                    if (
                      !window.confirm(`Remove “${book.title || "Untitled"}”?`)
                    )
                      return;
                    books.remove(book.id);
                    setBookId(null);
                    setShowDetail(false);
                  }}
                >
                  <BookForm
                    book={book}
                    onChange={(p) => books.update(book.id, p)}
                  />
                </Detail>
              ) : (
                <Empty>Pick a book, or add one.</Empty>
              ))}

            {section === "work" &&
              (item && workIndex !== null ? (
                <Detail
                  title={item.position || "New role"}
                  subtitle={item.company}
                  onBack={() => setShowDetail(false)}
                  onDelete={() => {
                    if (
                      !window.confirm(
                        `Remove “${item.position || "this role"}”?`,
                      )
                    )
                      return;
                    work.remove(workIndex);
                    setWorkIndex(null);
                    setShowDetail(false);
                  }}
                >
                  <WorkForm
                    item={item}
                    onChange={(p) => work.update(workIndex, p)}
                  />
                </Detail>
              ) : (
                <Empty>Pick a role, or add one.</Empty>
              ))}

            {section === "blog" &&
              (blog.draft && blog.editing !== null ? (
                <Detail
                  title={blog.draft.title || "New post"}
                  subtitle={blog.draft.published ? undefined : "Draft"}
                  // A draft has no live page to visit.
                  href={
                    blog.posts.find((p) => p.slug === blog.editing)?.published
                      ? `/blogs/${blog.editing}`
                      : undefined
                  }
                  onBack={() => setShowDetail(false)}
                  onDelete={
                    blog.editing
                      ? () => {
                          const post = blog.posts.find(
                            (p) => p.slug === blog.editing,
                          );
                          if (post) void blog.remove(post);
                        }
                      : undefined
                  }
                  wide
                >
                  <div className="flex flex-col gap-6">
                    <BlogMetaForm
                      draft={blog.draft}
                      set={blog.set}
                      isNew={blog.editing === ""}
                    />
                    <BlogBodyEditor
                      key={blog.editing}
                      value={blog.draft.content}
                      onChange={(content) => blog.set({ content })}
                    />
                  </div>
                </Detail>
              ) : (
                <Empty>
                  {blog.loading ? "Loading…" : "Pick a post, or start one."}
                </Empty>
              ))}
          </main>
        </div>

        <SaveBar
          dirty={store.dirty}
          saving={store.saving}
          onSave={() => void store.save()}
          onReset={store.reset}
          disabled={!!store.problem}
          problem={store.dirty ? store.problem : null}
        />
      </div>
    </div>
  );
}

function ListRow({
  selected,
  disabled,
  onSelect,
  media,
  title,
  subtitle,
  actions,
}: {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  media?: ReactNode;
  title: string;
  subtitle: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <li className="group relative">
      <button
        type="button"
        disabled={disabled}
        onClick={onSelect}
        aria-current={selected || undefined}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors",
          selected ? ui.selected : ui.hover,
        )}
      >
        {media}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{title}</span>
          <span
            className={cn(
              "flex min-w-0 items-center gap-1.5 text-xs",
              ui.muted,
            )}
          >
            {subtitle}
          </span>
        </span>
      </button>
      {actions && (
        <span className="absolute top-1/2 right-2 flex -translate-y-1/2 gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          {actions}
        </span>
      )}
    </li>
  );
}

function Detail({
  title,
  subtitle,
  href,
  onBack,
  onDelete,
  wide,
  children,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  onBack: () => void;
  onDelete?: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <header
        className={cn(
          "flex h-14 shrink-0 items-center gap-3 border-b px-4 md:px-8",
          ui.divider,
        )}
      >
        <Button
          variant="ghost"
          size="lg"
          className="-ml-2 md:hidden"
          onClick={onBack}
        >
          ← Back
        </Button>
        <h2 className="truncate font-medium">{title}</h2>
        {subtitle && (
          <span className={cn("hidden truncate sm:inline", ui.muted)}>
            {subtitle}
          </span>
        )}
        <span className="ml-auto" />
        {href && (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className={cn("shrink-0 text-xs", ui.muted, "hover:underline")}
          >
            View live ↗
          </a>
        )}
        {onDelete && (
          <Button variant="destructive" size="lg" onClick={onDelete}>
            Delete
          </Button>
        )}
      </header>
      <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
        <div className={cn("mx-auto", wide ? "max-w-4xl" : "max-w-2xl")}>
          {children}
        </div>
      </div>
    </>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-1 items-center justify-center py-20 text-sm",
        ui.faint,
      )}
    >
      {children}
    </div>
  );
}
