"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useId,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type StoreMode = "github" | "none";

export async function adminFetch<T>(
  url: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    headers:
      json !== undefined
        ? { "Content-Type": "application/json", ...rest.headers }
        : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    window.location.reload();
  }
  if (!res.ok) {
    throw new Error(data?.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Colours
//
// The site's body is white / neutral-900, but the shadcn `background` token is
// darker than neutral-900 in dark mode, so anything painted with it reads as a
// black hole. The admin uses these instead: surfaces and inputs sit a step
// *above* the page, never below it.
// ---------------------------------------------------------------------------

export const ui = {
  /** Panels, cards, list containers. */
  surface:
    "border border-neutral-200 bg-neutral-50/70 dark:border-white/[0.07] dark:bg-white/[0.025]",
  /** A row or card under the pointer / selected. */
  hover: "hover:bg-neutral-100 dark:hover:bg-white/[0.04]",
  selected: "bg-neutral-100 dark:bg-white/[0.06]",
  divider: "border-neutral-200 dark:border-white/[0.07]",
  muted: "text-neutral-500 dark:text-neutral-400",
  faint: "text-neutral-400 dark:text-neutral-500",
} as const;

export const inputClass = cn(
  "w-full rounded-lg border px-3 py-2 text-sm transition-colors outline-none",
  "border-neutral-200 bg-white placeholder:text-neutral-400",
  "hover:border-neutral-300 focus-visible:border-neutral-400 focus-visible:ring-3 focus-visible:ring-neutral-900/5",
  "dark:border-white/10 dark:bg-white/[0.04] dark:placeholder:text-neutral-500",
  "dark:hover:border-white/20 dark:focus-visible:border-white/30 dark:focus-visible:ring-white/10",
);

export const STATUS_DOT: Record<string, string> = {
  reading: "bg-amber-400",
  finished: "bg-emerald-500",
  want_to_read: "bg-sky-400",
};

// ---------------------------------------------------------------------------
// Status toasts + local previews for freshly uploaded images
// ---------------------------------------------------------------------------

type Notice = { kind: "success" | "error"; message: string } | null;

type AdminCtx = {
  mode: StoreMode;
  notify: (kind: "success" | "error", message: string) => void;
  /** Maps an uploaded image URL to a local object URL until the site redeploys. */
  previews: Record<string, string>;
  addPreview: (url: string, objectUrl: string) => void;
};

const AdminContext = createContext<AdminCtx | null>(null);

export function useAdmin(): AdminCtx {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used inside AdminProvider");
  return ctx;
}

export function AdminProvider({
  mode,
  children,
}: {
  mode: StoreMode;
  children: ReactNode;
}) {
  const [notice, setNotice] = useState<Notice>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});

  const notify = useCallback((kind: "success" | "error", message: string) => {
    setNotice({ kind, message });
    if (kind === "success") {
      window.setTimeout(
        () => setNotice((n) => (n?.message === message ? null : n)),
        6000,
      );
    }
  }, []);

  const addPreview = useCallback((url: string, objectUrl: string) => {
    setPreviews((p) => ({ ...p, [url]: objectUrl }));
  }, []);

  return (
    <AdminContext.Provider value={{ mode, notify, previews, addPreview }}>
      {/* color-scheme makes native selects, date pickers and colour wells
          follow the theme instead of rendering black-on-dark. */}
      <div className="[color-scheme:light] dark:[color-scheme:dark]">
        {children}
      </div>
      {notice && (
        <output className="fixed top-4 left-1/2 z-[60] flex max-w-[90vw] -translate-x-1/2 items-start gap-2.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-xs shadow-lg dark:border-white/10 dark:bg-neutral-800">
          <span
            className={cn(
              "mt-1 size-1.5 shrink-0 rounded-full",
              notice.kind === "success" ? "bg-emerald-500" : "bg-red-500",
            )}
          />
          <span className="whitespace-pre-wrap">{notice.message}</span>
          <button
            type="button"
            className={cn("-my-0.5 ml-1 px-1", ui.faint, "hover:text-current")}
            onClick={() => setNotice(null)}
            aria-label="Dismiss"
          >
            ×
          </button>
        </output>
      )}
    </AdminContext.Provider>
  );
}

export function savedMessage(mode: StoreMode, what: string): string {
  return mode === "github"
    ? `${what} committed. The site will update after the redeploy finishes (~1–2 min).`
    : `${what} saved to disk. Commit and push to publish.`;
}

// ---------------------------------------------------------------------------
// Form primitives
// ---------------------------------------------------------------------------

export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: ReactNode;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label
        htmlFor={id}
        className="text-xs font-medium text-neutral-600 dark:text-neutral-400"
      >
        {label}
      </label>
      {children(id)}
      {hint && <p className={cn("text-xs", ui.faint)}>{hint}</p>}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  multiline,
  rows = 3,
  placeholder,
  hint,
  type = "text",
  className,
  inputClassName,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  hint?: ReactNode;
  type?: string;
  className?: string;
  inputClassName?: string;
}) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id) =>
        multiline ? (
          <textarea
            id={id}
            className={cn(
              inputClass,
              "resize-y leading-relaxed",
              inputClassName,
            )}
            rows={rows}
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
          />
        ) : (
          <input
            id={id}
            type={type}
            className={cn(inputClass, inputClassName)}
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
          />
        )
      }
    </Field>
  );
}

/** A row of mutually exclusive buttons; replaces two- and three-way selects. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-label={label}
        className="flex rounded-lg border border-neutral-200 bg-neutral-100/80 p-0.5 dark:border-white/10 dark:bg-white/[0.03]"
      >
        {options.map((o) => (
          // biome-ignore lint/a11y/useSemanticElements: a styled segmented control; native radios can't hold rich labels this way
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs whitespace-nowrap transition-colors",
              value === o.value
                ? "bg-white font-medium shadow-xs dark:bg-white/[0.12]"
                : cn(ui.muted, "hover:text-neutral-900 dark:hover:text-white"),
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const HEX_RE = /^#[0-9a-f]{6}$/i;

/** Colour well + hex text. Empty means "automatic". */
export function ColorField({
  label,
  value,
  onChange,
  auto,
  autoLabel = "Auto",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The colour used when the value is empty, shown in the well. */
  auto: string;
  autoLabel?: string;
}) {
  const shown = HEX_RE.test(value)
    ? value
    : HEX_RE.test(auto)
      ? auto
      : "#000000";
  return (
    <Field label={label}>
      {(id) => (
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label={`${label} picker`}
            value={shown}
            onChange={(e) => onChange(e.target.value)}
            className="size-9 shrink-0 cursor-pointer rounded-lg border border-neutral-200 bg-transparent p-0.5 dark:border-white/10 [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch-wrapper]:p-0"
          />
          <input
            id={id}
            className={cn(inputClass, "font-mono text-xs")}
            value={value}
            placeholder={`${autoLabel} (${auto})`}
            onChange={(e) => onChange(e.target.value.trim())}
          />
          {value && (
            <button
              type="button"
              className={cn("shrink-0 text-xs", ui.muted, "hover:underline")}
              onClick={() => onChange("")}
            >
              Reset
            </button>
          )}
        </div>
      )}
    </Field>
  );
}

/** Comma / Enter separated chips. */
export function TagInput({
  label,
  value,
  onChange,
  placeholder = "Add and press Enter",
}: {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState("");
  const commit = () => {
    const parts = text
      .split(",")
      .map((t) => t.trim())
      .filter((t) => t && !value.includes(t));
    if (parts.length) onChange([...value, ...parts]);
    setText("");
  };
  return (
    <Field label={label}>
      {(id) => (
        <div
          className={cn(
            inputClass,
            "flex flex-wrap items-center gap-1.5 py-1.5 focus-within:border-neutral-400 dark:focus-within:border-white/30",
          )}
        >
          {value.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-md bg-neutral-100 py-0.5 pr-1 pl-2 text-xs dark:bg-white/10"
            >
              {tag}
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                className={cn("px-0.5", ui.faint, "hover:text-current")}
                onClick={() => onChange(value.filter((t) => t !== tag))}
              >
                ×
              </button>
            </span>
          ))}
          <input
            id={id}
            className="min-w-24 flex-1 bg-transparent py-0.5 text-sm outline-none placeholder:text-neutral-400 dark:placeholder:text-neutral-500"
            value={text}
            placeholder={value.length ? "" : placeholder}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                commit();
              } else if (e.key === "Backspace" && !text && value.length) {
                onChange(value.slice(0, -1));
              }
            }}
          />
        </div>
      )}
    </Field>
  );
}

/** Shows an image, preferring a local preview for not-yet-deployed uploads. */
export function PreviewImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const { previews } = useAdmin();
  const [failed, setFailed] = useState(false);
  const resolved = previews[src] ?? src;
  if (!src || failed) {
    return (
      <div
        title={src ? "Pending deploy" : "No image"}
        className={cn(
          "border border-dashed border-neutral-300 bg-neutral-100 dark:border-white/15 dark:bg-white/[0.03]",
          className,
        )}
      />
    );
  }
  return (
    // biome-ignore lint/performance/noImgElement: admin preview of arbitrary/blob URLs
    <img
      src={resolved}
      alt={alt}
      className={cn("object-cover", className)}
      onError={() => setFailed(true)}
    />
  );
}

export function useImageUpload(folder: "books" | "work" | "blog") {
  const { notify, addPreview } = useAdmin();
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File): Promise<string | null> => {
    setUploading(true);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("folder", folder);
      const { url } = await adminFetch<{ url: string }>("/api/admin/upload", {
        method: "POST",
        body: form,
      });
      addPreview(url, URL.createObjectURL(file));
      return url;
    } catch (err) {
      notify("error", err instanceof Error ? err.message : "Upload failed");
      return null;
    } finally {
      setUploading(false);
    }
  };

  return { upload, uploading };
}

export function UploadButton({
  folder,
  onUploaded,
  children = "Upload",
  className,
}: {
  folder: "books" | "work" | "blog";
  onUploaded: (url: string) => void;
  children?: ReactNode;
  className?: string;
}) {
  const { upload, uploading } = useImageUpload(folder);
  const fileId = useId();
  return (
    <>
      <input
        id={fileId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        className="sr-only"
        disabled={uploading}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const url = await upload(file);
          if (url) onUploaded(url);
        }}
      />
      <label
        htmlFor={fileId}
        className={cn(
          "inline-flex h-9 shrink-0 cursor-pointer items-center rounded-lg border border-neutral-200 px-3 text-xs font-medium transition-colors hover:bg-neutral-100 dark:border-white/10 dark:hover:bg-white/[0.06]",
          uploading && "pointer-events-none opacity-50",
          className,
        )}
      >
        {uploading ? "Uploading…" : children}
      </label>
    </>
  );
}

export function ImageInput({
  label,
  value,
  onChange,
  folder,
  hint,
  showPreview = true,
  previewClassName = "size-9 rounded-md",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  folder: "books" | "work" | "blog";
  hint?: ReactNode;
  showPreview?: boolean;
  previewClassName?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="flex items-center gap-2">
          {showPreview && (
            <PreviewImage
              key={value}
              src={value}
              alt=""
              className={cn("shrink-0", previewClassName)}
            />
          )}
          <input
            id={id}
            className={cn(inputClass, "min-w-0")}
            value={value}
            placeholder="Paste a URL, or upload"
            onChange={(e) => onChange(e.target.value)}
          />
          <UploadButton folder={folder} onUploaded={onChange} />
        </div>
      )}
    </Field>
  );
}

export function SaveBar({
  dirty,
  saving,
  onSave,
  onReset,
  disabled,
  problem,
}: {
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  onReset?: () => void;
  disabled?: boolean;
  problem?: string | null;
}) {
  const { mode } = useAdmin();
  return (
    <div
      className={cn(
        "flex items-center justify-end gap-2 border-t px-4 py-3",
        ui.divider,
      )}
    >
      <span
        className={cn("mr-auto text-xs", problem ? "text-red-500" : ui.muted)}
      >
        {problem ?? (dirty ? "Unsaved changes" : "All changes saved")}
      </span>
      {onReset && dirty && (
        <Button
          type="button"
          variant="ghost"
          size="lg"
          disabled={saving}
          onClick={onReset}
        >
          Discard
        </Button>
      )}
      <Button
        type="button"
        size="lg"
        disabled={!dirty || saving || disabled || mode === "none"}
        onClick={onSave}
        title={
          mode === "none" ? "Saving is off: GitHub isn't set up" : undefined
        }
      >
        {saving ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
