"use client";

import type { ReactNode } from "react";
import { useCoverColor } from "@/components/book-spread";
import {
  BOOK_STATUS_LABEL,
  type Book,
  type BookStatus,
} from "@/lib/book-utils";
import type { WorkItem } from "@/lib/content-types";
import { cn } from "@/lib/utils";
import type { BlogDraft } from "./admin-data";
import {
  ColorField,
  Field,
  ImageInput,
  inputClass,
  PreviewImage,
  Segmented,
  STATUS_DOT,
  slugify,
  TagInput,
  TextField,
  ui,
} from "./shared";

const STATUSES = Object.keys(BOOK_STATUS_LABEL) as BookStatus[];

export function FormSection({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex flex-col gap-4", className)}>
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        {description && (
          <p className={cn("mt-0.5 text-xs", ui.muted)}>{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

export function StatusDot({ status }: { status: BookStatus }) {
  return (
    <span
      className={cn("inline-block size-1.5 rounded-full", STATUS_DOT[status])}
    />
  );
}

// ---------------------------------------------------------------------------
// Books
// ---------------------------------------------------------------------------

/** Spine thickness at a 220px-tall book, in px; mirrors the shelf. */
function spineWidth(book: Book) {
  if (!book.pages) return 26;
  return Math.min(58, Math.max(22, 14 + book.pages * 0.036));
}

/** A flat stand-in for the shelf's 3D book: spine and cover side by side. */
export function SpinePreview({
  book,
  height = 180,
}: {
  book: Book;
  height?: number;
}) {
  const coverColor = useCoverColor(book.image);
  const spine = book.spine ?? {};
  const surname = book.author.trim().split(/\s+/).at(-1) ?? "";
  const width = (spineWidth(book) / 220) * height;
  const coverW = height * (2 / 3);

  const spineEl = (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-between overflow-hidden rounded-[2px] py-2 shadow-sm [writing-mode:vertical-rl]",
        spine.font === "sans" ? "font-sans" : "font-serif",
      )}
      style={{
        width,
        height,
        background: spine.background || coverColor,
        color: spine.color || "#f4f2ec",
      }}
    >
      {spine.image ? (
        <PreviewImage
          key={spine.image}
          src={spine.image}
          alt=""
          className="absolute inset-0 size-full"
        />
      ) : (
        <>
          <span className="truncate text-[11px] leading-none font-semibold">
            {book.title || "Title"}
          </span>
          <span className="text-[9px] leading-none opacity-80">
            {surname || "Author"}
          </span>
        </>
      )}
    </div>
  );

  return (
    <div
      className={cn("flex items-end gap-px", book.rtl && "flex-row-reverse")}
    >
      {spineEl}
      <div style={{ width: coverW, height }} className="shrink-0">
        <PreviewImage
          key={book.image}
          src={book.image}
          alt=""
          className={cn(
            "size-full shadow-sm",
            book.rtl ? "rounded-l-[3px]" : "rounded-r-[3px]",
          )}
        />
      </div>
    </div>
  );
}

function toDateInput(iso: string | undefined): string {
  return iso ? iso.slice(0, 10) : "";
}

function fromDateInput(value: string): string | undefined {
  if (!value) return undefined;
  return new Date(`${value}T12:00:00.000Z`).toISOString();
}

export function BookStatusField({
  value,
  onChange,
}: {
  value: BookStatus;
  onChange: (s: BookStatus) => void;
}) {
  return (
    <Segmented
      label="Status"
      value={value}
      onChange={onChange}
      options={STATUSES.map((s) => ({
        value: s,
        label: (
          <>
            <StatusDot status={s} />
            {BOOK_STATUS_LABEL[s]}
          </>
        ),
      }))}
    />
  );
}

/**
 * Every field of a book, grouped. `preview` places the live spine preview
 * beside the basics (wide layouts) or hides it (the caller shows its own).
 */
export function BookForm({
  book,
  onChange,
  preview = true,
}: {
  book: Book;
  onChange: (patch: Partial<Book>) => void;
  preview?: boolean;
}) {
  const coverColor = useCoverColor(book.image);
  const spine = book.spine ?? {};
  const setSpine = (patch: Partial<NonNullable<Book["spine"]>>) =>
    onChange({ spine: { ...spine, ...patch } });

  return (
    <div className="@container flex flex-col gap-8">
      <FormSection title="Book">
        <div className="flex gap-6">
          {preview && (
            <div className="hidden shrink-0 @lg:block">
              <SpinePreview book={book} />
            </div>
          )}
          <div className="grid min-w-0 flex-1 gap-4 @md:grid-cols-2">
            <TextField
              label="Title"
              value={book.title}
              onChange={(title) => onChange({ title })}
            />
            <TextField
              label="Author"
              value={book.author}
              onChange={(author) => onChange({ author })}
            />
            <div className="@md:col-span-2">
              <BookStatusField
                value={book.status}
                onChange={(status) => onChange({ status })}
              />
            </div>
            <ImageInput
              label="Cover"
              folder="books"
              value={book.image}
              onChange={(image) => onChange({ image })}
              showPreview={!preview}
              previewClassName="h-9 w-6 rounded-sm"
            />
            <Field label="Added">
              {(id) => (
                <input
                  id={id}
                  type="date"
                  className={inputClass}
                  value={toDateInput(book.addedAt)}
                  onChange={(e) =>
                    onChange({
                      addedAt: fromDateInput(e.target.value) ?? book.addedAt,
                    })
                  }
                />
              )}
            </Field>
          </div>
        </div>
      </FormSection>

      <FormSection
        title="On the shelf"
        description="How the spine looks on the home page. Leave colours blank to take them from the cover."
      >
        <div className="grid gap-4 @md:grid-cols-2">
          <TextField
            label="Pages"
            type="number"
            hint="Sets the spine's thickness."
            value={book.pages ? String(book.pages) : ""}
            onChange={(value) =>
              onChange({ pages: Number(value) > 0 ? Number(value) : undefined })
            }
          />
          <Segmented
            label="Reads"
            value={book.rtl ? "rtl" : "ltr"}
            onChange={(v) => onChange({ rtl: v === "rtl" || undefined })}
            options={[
              { value: "ltr", label: "Left to right" },
              { value: "rtl", label: "Right to left" },
            ]}
          />
          <ColorField
            label="Spine colour"
            value={spine.background ?? ""}
            auto={coverColor}
            autoLabel="From cover"
            onChange={(background) =>
              setSpine({ background: background || undefined })
            }
          />
          <ColorField
            label="Spine text"
            value={spine.color ?? ""}
            auto="#f4f2ec"
            autoLabel="Default"
            onChange={(color) => setSpine({ color: color || undefined })}
          />
          <Segmented
            label="Spine font"
            value={spine.font ?? "serif"}
            onChange={(font) => setSpine({ font })}
            options={[
              {
                value: "serif",
                label: <span className="font-serif">Serif</span>,
              },
              { value: "sans", label: <span className="font-sans">Sans</span> },
            ]}
          />
          <ImageInput
            label="Spine photo"
            hint="Optional. Replaces the drawn spine."
            folder="books"
            value={spine.image ?? ""}
            showPreview={false}
            onChange={(image) => setSpine({ image: image || undefined })}
          />
        </div>
      </FormSection>

      <FormSection title="Notes">
        <TextField
          label="Summary"
          multiline
          rows={4}
          placeholder="What it's about, what stuck with you…"
          value={book.summary ?? ""}
          onChange={(summary) => onChange({ summary })}
        />
      </FormSection>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Experience
// ---------------------------------------------------------------------------

export function WorkForm({
  item,
  onChange,
}: {
  item: WorkItem;
  onChange: (patch: Partial<WorkItem>) => void;
}) {
  return (
    <div className="@container flex flex-col gap-8">
      <FormSection title="Role">
        <div className="grid gap-4 @md:grid-cols-2">
          <TextField
            label="Position"
            value={item.position}
            onChange={(position) => onChange({ position })}
          />
          <TextField
            label="Company"
            value={item.company}
            onChange={(company) => onChange({ company })}
          />
          <TextField
            label="Dates"
            value={item.date}
            placeholder="2025 – Present"
            hint="Include “Present” for the green pulse."
            onChange={(date) => onChange({ date })}
          />
          <TextField
            label="Location"
            value={item.location}
            placeholder="Orlando, FL"
            onChange={(location) => onChange({ location })}
          />
        </div>
      </FormSection>
      <FormSection title="Details">
        <div className="grid gap-4 @md:grid-cols-2">
          <TextField
            label="Description"
            multiline
            rows={3}
            className="@md:col-span-2"
            value={item.description}
            onChange={(description) => onChange({ description })}
          />
          <div className="@md:col-span-2">
            <TagInput
              label="Skills"
              value={item.skills}
              onChange={(skills) => onChange({ skills })}
            />
          </div>
          <ImageInput
            label="Logo"
            folder="work"
            value={item.imageSrc}
            onChange={(imageSrc) => onChange({ imageSrc })}
            previewClassName="size-9 rounded-md"
          />
          <TextField
            label="Link"
            value={item.href}
            placeholder="https://…"
            onChange={(href) => onChange({ href })}
          />
        </div>
      </FormSection>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Blog
// ---------------------------------------------------------------------------

export function BlogMetaForm({
  draft,
  set,
  isNew,
}: {
  draft: BlogDraft;
  set: (patch: Partial<BlogDraft>) => void;
  isNew: boolean;
}) {
  return (
    <div className="@container grid gap-4 @md:grid-cols-2">
      <Segmented
        label="Status"
        className="@md:col-span-2"
        value={draft.published ? "published" : "draft"}
        onChange={(status) =>
          set(
            status === "published"
              ? // Going live dates the post today; the date stays editable.
                { published: true, publishedAt: new Date().toISOString() }
              : { published: false },
          )
        }
        options={[
          {
            value: "draft",
            label: (
              <>
                <span className="size-1.5 rounded-full bg-amber-400" />
                Draft · only here
              </>
            ),
          },
          {
            value: "published",
            label: (
              <>
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Published · on the site
              </>
            ),
          },
        ]}
      />
      <TextField
        label="Title"
        value={draft.title}
        onChange={(title) =>
          set(
            isNew && (!draft.slug || draft.slug === slugify(draft.title))
              ? { title, slug: slugify(title) }
              : { title },
          )
        }
      />
      <TextField
        label="Slug"
        value={draft.slug}
        inputClassName="font-mono text-xs"
        hint={
          isNew
            ? `/blogs/${draft.slug || "…"}`
            : "Renaming moves the URL; views and comments stay on the old one."
        }
        onChange={(slug) => set({ slug: slugify(slug) })}
      />
      <TextField
        label="Summary"
        multiline
        rows={2}
        className="@md:col-span-2"
        value={draft.summary}
        onChange={(summary) => set({ summary })}
      />
      <Field
        label="Published"
        hint={draft.published ? undefined : "Set to today when you publish."}
      >
        {(id) => (
          <input
            id={id}
            type="date"
            className={inputClass}
            value={draft.publishedAt.slice(0, 10)}
            onChange={(e) =>
              e.target.value &&
              set({
                publishedAt: new Date(
                  `${e.target.value}T12:00:00.000Z`,
                ).toISOString(),
              })
            }
          />
        )}
      </Field>
      <TagInput
        label="Tags"
        value={draft.tags}
        onChange={(tags) => set({ tags })}
      />
    </div>
  );
}
