"use client";

import { useState } from "react";
import type { AdminBlogListItem, AdminBlogPost } from "@/lib/admin/blog-admin";
import type { Book } from "@/lib/book-utils";
import type { WorkItem } from "@/lib/content-types";
import { adminFetch, savedMessage, useAdmin } from "./shared";
import { useDocEditor } from "./use-doc-editor";

// ---------------------------------------------------------------------------
// Books + experience: one JSON document each, edited as a whole.
// ---------------------------------------------------------------------------

export function useBooks(initial: Book[]) {
  const doc = useDocEditor("books", initial, "Books");

  const update = (id: string, patch: Partial<Book>) =>
    doc.setDraft((books) =>
      books.map((b) =>
        b.id === id
          ? { ...b, ...patch, updatedAt: new Date().toISOString() }
          : b,
      ),
    );

  const add = (): string => {
    const now = new Date().toISOString();
    const id = `book-${Date.now().toString(36)}`;
    doc.setDraft((books) => [
      {
        id,
        title: "",
        author: "",
        image: "",
        status: "reading",
        summary: "",
        addedAt: now,
        updatedAt: now,
      },
      ...books,
    ]);
    return id;
  };

  const remove = (id: string) =>
    doc.setDraft((books) => books.filter((b) => b.id !== id));

  const problem = firstProblem(doc.draft.map(bookProblem));
  return { ...doc, update, add, remove, problem };
}

export function bookProblem(book: Book): string | null {
  const missing = [
    !book.title.trim() && "title",
    !book.author.trim() && "author",
    !book.image.trim() && "cover",
  ].filter(Boolean);
  if (!missing.length) return null;
  return `“${book.title || "Untitled book"}” is missing: ${missing.join(", ")}`;
}

const EMPTY_WORK: WorkItem = {
  company: "",
  position: "",
  location: "",
  date: "",
  imageSrc: "",
  href: "",
  description: "",
  skills: [],
};

export function useWork(initial: WorkItem[]) {
  const doc = useDocEditor("work", initial, "Experience");

  const update = (i: number, patch: Partial<WorkItem>) =>
    doc.setDraft((items) =>
      items.map((item, j) => (j === i ? { ...item, ...patch } : item)),
    );

  const add = () => doc.setDraft((items) => [{ ...EMPTY_WORK }, ...items]);

  const remove = (i: number) =>
    doc.setDraft((items) => items.filter((_, j) => j !== i));

  const move = (from: number, to: number) =>
    doc.setDraft((items) => {
      if (to < 0 || to >= items.length) return items;
      const next = [...items];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });

  const problem = firstProblem(doc.draft.map(workProblem));
  return { ...doc, update, add, remove, move, problem };
}

export function workProblem(w: WorkItem): string | null {
  const missing = (
    [
      ["position", w.position],
      ["company", w.company],
      ["location", w.location],
      ["dates", w.date],
      ["logo", w.imageSrc],
      ["link", w.href],
      ["description", w.description],
    ] as const
  )
    .filter(([, v]) => !v.trim())
    .map(([k]) => k);
  if (!missing.length) return null;
  return `“${w.position || "New experience"}” is missing: ${missing.join(", ")}`;
}

function firstProblem(list: (string | null)[]): string | null {
  return list.find(Boolean) ?? null;
}

// ---------------------------------------------------------------------------
// Blog: one MDX file per post, loaded and saved one at a time.
// ---------------------------------------------------------------------------

export type BlogDraft = Omit<AdminBlogPost, "tags"> & { tags: string[] };

function newPost(): BlogDraft {
  return {
    slug: "",
    title: "",
    summary: "",
    publishedAt: new Date().toISOString(),
    tags: [],
    // New posts start unpublished, so they can be saved half-written.
    published: false,
    content: "",
  };
}

export function useBlog(initial: AdminBlogListItem[]) {
  const { mode, notify } = useAdmin();
  const [posts, setPosts] = useState(initial);
  /** Slug of the open post; "" = a new post; null = none open. */
  const [editing, setEditing] = useState<string | null>(null);
  const [saved, setSaved] = useState<BlogDraft | null>(null);
  const [draft, setDraft] = useState<BlogDraft | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const dirty =
    draft !== null && JSON.stringify(draft) !== JSON.stringify(saved);

  const confirmLeave = () =>
    !dirty || window.confirm("Discard unsaved changes to this post?");

  const open = async (slug: string) => {
    if (slug === editing || !confirmLeave()) return;
    setLoading(true);
    try {
      const { data } = await adminFetch<{ data: AdminBlogPost }>(
        `/api/admin/blog/${slug}`,
      );
      setSaved(data);
      setDraft(data);
      setEditing(slug);
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  };

  const startNew = () => {
    if (!confirmLeave()) return;
    const d = newPost();
    setSaved(d);
    setDraft(d);
    setEditing("");
  };

  const close = () => {
    if (!confirmLeave()) return;
    setEditing(null);
    setDraft(null);
    setSaved(null);
  };

  const set = (patch: Partial<BlogDraft>) =>
    setDraft((d) => (d ? { ...d, ...patch } : d));

  const save = async () => {
    if (!draft || editing === null) return;
    setSaving(true);
    try {
      const isNew = editing === "";
      const { post } = await adminFetch<{ post: AdminBlogPost }>(
        isNew ? "/api/admin/blog" : `/api/admin/blog/${editing}`,
        { method: isNew ? "POST" : "PUT", json: { data: draft } },
      );
      const { content: _c, ...item } = post;
      setPosts((list) =>
        [
          ...list.filter((p) => p.slug !== editing && p.slug !== post.slug),
          item,
        ].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
      );
      setSaved(post);
      setDraft(post);
      setEditing(post.slug);
      notify("success", savedMessage(mode, `“${post.title}”`));
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item: AdminBlogListItem) => {
    if (
      !window.confirm(
        `Delete “${item.title}”? This removes content/blog/${item.slug}.mdx.`,
      )
    )
      return;
    try {
      await adminFetch(`/api/admin/blog/${item.slug}`, { method: "DELETE" });
      setPosts((list) => list.filter((p) => p.slug !== item.slug));
      if (editing === item.slug) {
        setEditing(null);
        setDraft(null);
        setSaved(null);
      }
      notify("success", savedMessage(mode, "Deletion"));
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Delete failed");
    }
  };

  const problem = !draft
    ? null
    : !draft.title.trim()
      ? "The post needs a title"
      : !draft.slug
        ? "The post needs a slug"
        : !draft.published
          ? null // a draft only needs a title and slug
          : !draft.summary.trim()
            ? "A published post needs a summary"
            : !draft.content.trim()
              ? "A published post needs some content"
              : null;

  return {
    posts,
    editing,
    draft,
    loading,
    saving,
    dirty,
    problem,
    open,
    startNew,
    close,
    set,
    save,
    reset: () => setDraft(saved),
    remove,
  };
}

export type BooksState = ReturnType<typeof useBooks>;
export type WorkState = ReturnType<typeof useWork>;
export type BlogState = ReturnType<typeof useBlog>;
