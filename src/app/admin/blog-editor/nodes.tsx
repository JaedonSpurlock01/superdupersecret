"use client";

import Image from "@tiptap/extension-image";
import {
  mergeAttributes,
  Node,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useAdmin } from "../shared";

/**
 * The two nodes the blog editor adds to Tiptap's Markdown:
 *
 * - `mdxBlock` keeps raw MDX (`<div className=…>…</div>`, `import …`) byte
 *   for byte, so a post with JSX survives a trip through the editor. Without
 *   it, Markdown would mangle or flatten the JSX.
 * - `image` is block-level and can be cropped vertically. An uncropped image
 *   is plain `![alt](src)`; a cropped one is written as an MDX `<img>`, since
 *   Markdown images can't carry a shape.
 */

const ring =
  "in-[.ProseMirror-focused]:ring-2 in-[.ProseMirror-focused]:ring-blue-500/60";

// ---------------------------------------------------------------------------
// MDX block
// ---------------------------------------------------------------------------

/** Length of the JSX element at the start of `src`, balancing same-named tags. */
function jsxElementLength(src: string): number {
  const open = src.match(/^<([A-Za-z][\w.:-]*)/);
  if (!open) return 0;
  const tag = open[1].replace(/\./g, "\\.");
  const attrs = `(?:[^>"'{]|"[^"]*"|'[^']*'|\\{[^}]*\\})*?`;
  const re = new RegExp(`<(/?)${tag}\\b${attrs}(/?)>`, "g");
  let depth = 0;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m[1]) depth -= 1;
    else if (!m[2]) depth += 1;
    if (depth === 0) return m.index + m[0].length;
  }
  return 0;
}

export const MdxBlock = Node.create({
  name: "mdxBlock",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return { source: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "div[data-mdx-block]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-mdx-block": "" })];
  },
  markdownTokenizer: {
    name: "mdxBlock",
    level: "block",
    start: (src: string) => src.search(/^(?:<[A-Za-z]|(?:import|export)\s)/m),
    tokenize: (src: string) => {
      const esm = src.match(/^(?:import|export)\s[^\n]*(?:\n|$)/);
      if (esm) return { type: "mdxBlock", raw: esm[0], text: esm[0].trimEnd() };
      const length = jsxElementLength(src);
      if (!length) return undefined;
      // Take the rest of the closing tag's line too.
      const rest = src.slice(length).match(/^[^\n]*(?:\n|$)/)?.[0] ?? "";
      const raw = src.slice(0, length) + rest;
      return { type: "mdxBlock", raw, text: raw.trimEnd() };
    },
  },
  parseMarkdown: (token) => {
    const source = token.text ?? token.raw ?? "";
    // A cropped image the editor wrote comes back as an image, not raw MDX.
    return parseCroppedImage(source) ?? { type: "mdxBlock", attrs: { source } };
  },
  renderMarkdown: (node) => node.attrs?.source ?? "",
  addNodeView() {
    return ReactNodeViewRenderer(MdxBlockView);
  },
});

/** A rough HTML preview of a JSX block: className → class, `{…}` props dropped. */
function previewHtml(source: string, previews: Record<string, string>) {
  return source
    .replace(/<\/?script\b[^>]*>/gi, "")
    .replace(/\bclassName=/g, "class=")
    .replace(/\s\w+=\{[^}]*\}/g, "")
    .replace(/src="([^"]+)"/g, (_, src) => `src="${previews[src] ?? src}"`);
}

function MdxBlockView({
  node,
  updateAttributes,
  selected,
}: ReactNodeViewProps) {
  const { previews } = useAdmin();
  const source: string = node.attrs.source;
  const [editing, setEditing] = useState(false);
  const isEsm = /^(import|export)\s/.test(source);
  const tag = source.match(/^<([\w.:-]+)/)?.[1] ?? "esm";
  // Only plain HTML elements can be previewed; components and ESM show source.
  const previewable = !isEsm && /^[a-z]/.test(tag);
  const showSource = editing || !previewable;

  return (
    <NodeViewWrapper
      className={cn(
        "not-prose my-6 overflow-hidden rounded-lg border border-dashed border-neutral-300 dark:border-white/15",
        selected && ring,
      )}
    >
      <div
        contentEditable={false}
        className="flex items-center gap-2 border-b border-dashed border-neutral-300 bg-neutral-50 px-3 py-1.5 text-[11px] text-neutral-500 dark:border-white/15 dark:bg-white/[0.03]"
      >
        <span className="font-mono">
          MDX · {isEsm ? "import/export" : `<${tag}>`}
        </span>
        {previewable && (
          <button
            type="button"
            className="ml-auto rounded px-1.5 py-0.5 hover:bg-neutral-200 dark:hover:bg-white/10"
            onClick={() => setEditing((e) => !e)}
          >
            {editing ? "Preview" : "Edit source"}
          </button>
        )}
      </div>
      {showSource ? (
        <textarea
          aria-label="MDX source"
          spellCheck={false}
          className="block w-full resize-y bg-transparent px-3 py-2 font-mono text-xs leading-relaxed outline-none"
          rows={Math.min(14, source.split("\n").length + 1)}
          value={source}
          onChange={(e) => updateAttributes({ source: e.target.value })}
          // Typing here is the textarea's, not the editor's.
          onKeyDown={(e) => e.stopPropagation()}
        />
      ) : (
        <div
          contentEditable={false}
          className="p-3 [&_img]:max-h-80 [&_img]:w-full [&_img]:object-cover"
          dangerouslySetInnerHTML={{ __html: previewHtml(source, previews) }}
        />
      )}
    </NodeViewWrapper>
  );
}

// ---------------------------------------------------------------------------
// Image, with a vertical crop
// ---------------------------------------------------------------------------

// The crop is stored as an aspect ratio, not a height, so it keeps its shape at
// any column width; `focus` is which part (0 top … 100 bottom) the crop shows.
const CROP_CLASS = "w-full rounded-lg object-cover";
const MIN_CROP_PX = 80;

const escapeAttr = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const unescapeAttr = (v: string) =>
  v.replace(/&quot;/g, '"').replace(/&amp;/g, "&");

function stringAttr(source: string, name: string) {
  return source.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];
}

function parseCroppedImage(source: string) {
  if (!/^<img\s[\s\S]*\/>$/.test(source.trim())) return null;
  const src = stringAttr(source, "src");
  const aspect = Number(source.match(/aspectRatio:\s*([\d.]+)/)?.[1]);
  if (!src || !aspect) return null;
  const focus = Number(
    source.match(/objectPosition:\s*"50% ([\d.]+)%"/)?.[1] ?? 50,
  );
  return {
    type: "image",
    attrs: {
      src: unescapeAttr(src),
      alt: unescapeAttr(stringAttr(source, "alt") ?? ""),
      aspect,
      focus: Number.isFinite(focus) ? focus : 50,
    },
  };
}

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Follows the pointer until it is released; `onMove` gets the y distance. */
function trackDrag(
  e: React.PointerEvent,
  onMove: (dy: number) => void,
  onEnd: () => void,
) {
  e.preventDefault();
  e.stopPropagation();
  const target = e.currentTarget as HTMLElement;
  target.setPointerCapture(e.pointerId);
  const startY = e.clientY;
  const move = (ev: PointerEvent) => onMove(ev.clientY - startY);
  const end = () => {
    target.removeEventListener("pointermove", move);
    target.removeEventListener("pointerup", end);
    target.removeEventListener("pointercancel", end);
    onEnd();
  };
  target.addEventListener("pointermove", move);
  target.addEventListener("pointerup", end);
  target.addEventListener("pointercancel", end);
}

function ImageView({ node, updateAttributes, selected }: ReactNodeViewProps) {
  const { previews } = useAdmin();
  const src: string = node.attrs.src;
  const aspect: number | null = node.attrs.aspect;
  const focus: number = node.attrs.focus ?? 50;
  const uploading = src.startsWith("blob:");
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [dragging, setDragging] = useState<"crop" | "pan" | null>(null);

  /** Width, current height, and the uncropped height of the image. */
  const measure = () => {
    const b = box.current;
    const i = img.current;
    if (!b || !i?.naturalWidth) return null;
    const width = b.offsetWidth;
    return {
      width,
      height: b.offsetHeight,
      full: (width * i.naturalHeight) / i.naturalWidth,
    };
  };

  /** Crops to `height` px; at (near) full height the crop is removed. */
  const cropTo = (height: number, full: number, width: number) => {
    const h = clamp(height, Math.min(MIN_CROP_PX, full), full);
    updateAttributes({ aspect: h >= full - 2 ? null : round3(width / h) });
  };

  const startCrop = (e: React.PointerEvent) => {
    const m = measure();
    if (!m) return;
    setDragging("crop");
    trackDrag(
      e,
      (dy) => cropTo(m.height + dy, m.full, m.width),
      () => setDragging(null),
    );
  };

  const startPan = (e: React.PointerEvent) => {
    const m = measure();
    const hidden = m ? m.full - m.height : 0;
    if (!aspect || !m || hidden <= 0) return;
    setDragging("pan");
    trackDrag(
      e,
      (dy) =>
        updateAttributes({
          focus: Math.round(clamp(focus - (dy / hidden) * 100, 0, 100)),
        }),
      () => setDragging(null),
    );
  };

  const onHandleKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    e.stopPropagation();
    const step = e.key === "ArrowUp" ? -1 : 1;
    if (e.shiftKey) {
      if (aspect) updateAttributes({ focus: clamp(focus + step * 5, 0, 100) });
      return;
    }
    const m = measure();
    if (m) cropTo(m.height + step * 20, m.full, m.width);
  };

  return (
    <NodeViewWrapper className="not-prose group/img my-6">
      <figure className="flex flex-col gap-2">
        <div
          ref={box}
          contentEditable={false}
          className={cn(
            "relative overflow-hidden rounded-lg",
            selected && ring,
          )}
          style={aspect ? { aspectRatio: aspect } : undefined}
        >
          {/* biome-ignore lint/performance/noImgElement: the editor shows the raw upload */}
          <img
            ref={img}
            src={previews[src] ?? src}
            alt={node.attrs.alt ?? ""}
            draggable={false}
            onPointerDown={startPan}
            className={cn(
              "block w-full select-none transition-opacity",
              aspect &&
                "h-full cursor-grab touch-none object-cover active:cursor-grabbing",
              uploading && "animate-pulse opacity-60",
            )}
            style={aspect ? { objectPosition: `50% ${focus}%` } : undefined}
          />
          <button
            type="button"
            aria-label="Crop height"
            title="Drag to crop · double-click to reset · ↑↓ to crop, ⇧↑↓ to move"
            onPointerDown={startCrop}
            onKeyDown={onHandleKey}
            onDoubleClick={() => updateAttributes({ aspect: null, focus: 50 })}
            className={cn(
              "absolute inset-x-0 bottom-0 flex h-4 cursor-ns-resize touch-none items-end justify-center pb-1 opacity-0 outline-none transition-opacity group-hover/img:opacity-100 focus-visible:opacity-100",
              (dragging || selected) && "opacity-100",
            )}
          >
            <span className="h-1 w-10 rounded-full bg-white shadow ring-1 ring-black/20" />
          </button>
          {dragging && (
            <span className="pointer-events-none absolute top-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-white tabular-nums">
              {dragging === "pan"
                ? `${focus}%`
                : aspect
                  ? `${aspect}:1`
                  : "Original"}
            </span>
          )}
        </div>
        <input
          aria-label="Alt text"
          className="bg-transparent text-center text-xs text-neutral-500 outline-none placeholder:text-neutral-400"
          placeholder={
            uploading ? "Uploading…" : "Alt text (describe the image)"
          }
          value={node.attrs.alt ?? ""}
          onChange={(e) => updateAttributes({ alt: e.target.value })}
          onKeyDown={(e) => e.stopPropagation()}
        />
      </figure>
    </NodeViewWrapper>
  );
}

export const BlogImage = Image.extend({
  // Not draggable: a draggable wrapper turns any press-and-move inside it (the
  // crop handle, panning) into a native drag, which cancels the gesture.
  draggable: false,
  addAttributes() {
    return {
      ...this.parent?.(),
      aspect: { default: null, rendered: false },
      focus: { default: 50, rendered: false },
    };
  },
  renderMarkdown: (node) => {
    const {
      src = "",
      alt = "",
      title = "",
      aspect,
      focus = 50,
    } = node.attrs ?? {};
    if (!aspect) {
      return title ? `![${alt}](${src} "${title}")` : `![${alt}](${src})`;
    }
    return `<img src="${escapeAttr(src)}" alt="${escapeAttr(alt)}" className="${CROP_CLASS}" style={{ aspectRatio: ${aspect}, objectPosition: "50% ${focus}%" }} />`;
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageView);
  },
}).configure({ inline: false });
