"use client";

import { Placeholder } from "@tiptap/extensions";
import { Markdown } from "@tiptap/markdown";
import { NodeSelection } from "@tiptap/pm/state";
import {
  type Editor,
  EditorContent,
  useEditor,
  useEditorState,
} from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { ui, useImageUpload } from "../shared";
import { BlogImage, MdxBlock } from "./nodes";
import { Toolbar } from "./toolbar";

/**
 * The post body as rich text, stored as MDX: Tiptap with its Markdown
 * extension, plus images (paste, drop or pick; cropped vertically) and blocks
 * of raw MDX kept verbatim. Opening a post never rewrites its source; only a
 * real edit emits a change.
 */

const proseClass = cn(
  "blog-prose prose prose-neutral max-w-none min-h-[50vh] px-6 py-6 outline-none md:px-10 dark:prose-invert",
  // The placeholder on an empty document.
  "[&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-neutral-400 [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
  "[&_.ProseMirror-selectednode]:outline-none",
);

function imagesIn(data: DataTransfer | null): File[] {
  return Array.from(data?.files ?? []).filter((f) =>
    f.type.startsWith("image/"),
  );
}

/**
 * Shows each file at once from a local URL, then swaps in its uploaded URL,
 * or takes it out again if the upload fails (the failure is already shown).
 */
function insertImages(
  editor: Editor,
  files: File[],
  upload: (file: File) => Promise<string | null>,
  at?: number,
) {
  const { selection } = editor.state;
  // A selected block (an image, an MDX block) stays; the image goes after it.
  let pos =
    at ?? (selection instanceof NodeSelection ? selection.to : undefined);
  for (const file of files) {
    const temp = URL.createObjectURL(file);
    const node = { type: "image", attrs: { src: temp, alt: "" } };
    const chain = editor.chain().focus();
    (pos === undefined
      ? chain.insertContent(node)
      : chain.insertContentAt(pos, node)
    ).run();
    pos = editor.state.selection.to;

    void upload(file).then((url) => {
      if (editor.isDestroyed) return;
      editor.state.doc.descendants((n, offset) => {
        if (n.type.name !== "image" || n.attrs.src !== temp) return;
        const tr = url
          ? editor.state.tr.setNodeMarkup(offset, undefined, {
              ...n.attrs,
              src: url,
            })
          : editor.state.tr.delete(offset, offset + n.nodeSize);
        editor.view.dispatch(tr);
        return false;
      });
      if (!url) URL.revokeObjectURL(temp);
    });
  }
}

function WordCount({ editor }: { editor: Editor }) {
  const words = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e.state.doc.textContent.split(/\s+/).filter(Boolean).length,
  });
  return (
    <span className={cn("text-xs tabular-nums", ui.faint)}>
      {words.toLocaleString()} words · {Math.max(1, Math.round(words / 230))}{" "}
      min read
    </span>
  );
}

export function BlogBodyEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { upload } = useImageUpload("blog");
  // Handlers are read through refs: the editor is made once.
  const latest = useRef({ upload, onChange });
  latest.current = { upload, onChange };
  /** The Markdown the editor last emitted, to tell its own echo from an outside change. */
  const emitted = useRef(value);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
      Markdown,
      BlogImage,
      MdxBlock,
      Placeholder.configure({ placeholder: "Write, or paste an image…" }),
    ],
    content: value,
    contentType: "markdown",
    editorProps: {
      attributes: { class: proseClass, "aria-label": "Post content" },
      handlePaste: (_view, event) => {
        const files = imagesIn(event.clipboardData);
        if (!files.length || !editorRef.current) return false;
        insertImages(editorRef.current, files, latest.current.upload);
        return true;
      },
      handleDrop: (view, event) => {
        const files = imagesIn(event.dataTransfer);
        if (!files.length || !editorRef.current) return false;
        const at = view.posAtCoords({
          left: event.clientX,
          top: event.clientY,
        });
        insertImages(editorRef.current, files, latest.current.upload, at?.pos);
        return true;
      },
    },
    onUpdate: ({ editor }) => {
      const markdown = editor.getMarkdown();
      emitted.current = markdown;
      latest.current.onChange(markdown);
    },
  });
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  // The post changed from outside the editor (Discard, a save that normalised it).
  useEffect(() => {
    if (!editor || value === emitted.current) return;
    emitted.current = value;
    editor.commands.setContent(value, {
      contentType: "markdown",
      emitUpdate: false,
    });
  }, [editor, value]);

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-white/10">
      {editor && (
        <Toolbar
          editor={editor}
          onImages={(files) => insertImages(editor, files, upload)}
          // -top-6 cancels the detail pane's py-6, so the stuck toolbar sits
          // flush under the header instead of letting text show above it.
          className="sticky -top-6 z-20 rounded-t-xl border-b border-neutral-200 bg-white/90 backdrop-blur dark:border-white/10 dark:bg-neutral-900/90"
        />
      )}
      <EditorContent editor={editor} />
      <div
        className={cn("flex items-center gap-3 border-t px-4 py-2", ui.divider)}
      >
        {editor && <WordCount editor={editor} />}
        <span className={cn("ml-auto text-xs", ui.faint)}>
          Paste or drop images anywhere
        </span>
      </div>
    </div>
  );
}
