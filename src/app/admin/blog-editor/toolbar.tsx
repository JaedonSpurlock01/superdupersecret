"use client";

import {
  CodeIcon,
  Image01Icon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Link01Icon,
  MinusSignIcon,
  QuoteDownIcon,
  RedoIcon,
  SourceCodeIcon,
  TextBoldIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
  UndoIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { type Editor, useEditorState } from "@tiptap/react";
import { useId } from "react";
import { cn } from "@/lib/utils";

const STYLES = {
  p: "Text",
  h1: "Heading 1",
  h2: "Heading 2",
  h3: "Heading 3",
  code: "Code block",
} as const;
type Style = keyof typeof STYLES;

function setStyle(editor: Editor, style: Style) {
  const chain = editor.chain().focus();
  if (style === "p") return chain.setParagraph().run();
  if (style === "code") return chain.setCodeBlock().run();
  return chain.setHeading({ level: Number(style[1]) as 1 | 2 | 3 }).run();
}

export function toggleLink(editor: Editor) {
  if (editor.isActive("link")) {
    editor.chain().focus().unsetLink().run();
    return;
  }
  const href = window.prompt("Link to")?.trim();
  if (href)
    editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
}

const buttonClass =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 disabled:pointer-events-none disabled:opacity-35 dark:text-neutral-400 dark:hover:bg-white/[0.06] dark:hover:text-white";

function ToolButton({
  icon,
  label,
  on,
  disabled,
  onClick,
}: {
  icon: IconSvgElement;
  label: string;
  on?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      disabled={disabled}
      // Keep the editor's selection: a click here must not blur it.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        buttonClass,
        on &&
          "bg-neutral-100 text-neutral-900 dark:bg-white/10 dark:text-white",
      )}
    >
      <HugeiconsIcon icon={icon} size={16} strokeWidth={1.75} />
    </button>
  );
}

const Divider = () => (
  <span className="mx-1 h-5 w-px shrink-0 bg-neutral-200 dark:bg-white/10" />
);

export function Toolbar({
  editor,
  onImages,
  className,
}: {
  editor: Editor;
  onImages: (files: File[]) => void;
  className?: string;
}) {
  const fileId = useId();
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      style: (e.isActive("heading", { level: 1 })
        ? "h1"
        : e.isActive("heading", { level: 2 })
          ? "h2"
          : e.isActive("heading", { level: 3 })
            ? "h3"
            : e.isActive("codeBlock")
              ? "code"
              : "p") as Style,
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const run = (
    fn: (c: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>,
  ) => fn(editor.chain().focus()).run();

  return (
    <div
      className={cn(
        "flex items-center gap-0.5 overflow-x-auto px-2 py-1.5",
        className,
      )}
    >
      <ToolButton
        icon={UndoIcon}
        label="Undo (⌘Z)"
        disabled={!s.canUndo}
        onClick={() => run((c) => c.undo())}
      />
      <ToolButton
        icon={RedoIcon}
        label="Redo (⇧⌘Z)"
        disabled={!s.canRedo}
        onClick={() => run((c) => c.redo())}
      />
      <Divider />
      <select
        aria-label="Text style"
        value={s.style}
        onChange={(e) => setStyle(editor, e.target.value as Style)}
        className="h-8 w-32 shrink-0 cursor-pointer rounded-md bg-transparent px-2 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-white/[0.06]"
      >
        {(Object.keys(STYLES) as Style[]).map((k) => (
          <option key={k} value={k}>
            {STYLES[k]}
          </option>
        ))}
      </select>
      <Divider />
      <ToolButton
        icon={TextBoldIcon}
        label="Bold (⌘B)"
        on={s.bold}
        onClick={() => run((c) => c.toggleBold())}
      />
      <ToolButton
        icon={TextItalicIcon}
        label="Italic (⌘I)"
        on={s.italic}
        onClick={() => run((c) => c.toggleItalic())}
      />
      <ToolButton
        icon={TextStrikethroughIcon}
        label="Strikethrough"
        on={s.strike}
        onClick={() => run((c) => c.toggleStrike())}
      />
      <ToolButton
        icon={CodeIcon}
        label="Inline code (⌘E)"
        on={s.code}
        onClick={() => run((c) => c.toggleCode())}
      />
      <ToolButton
        icon={Link01Icon}
        label="Link"
        on={s.link}
        onClick={() => toggleLink(editor)}
      />
      <Divider />
      <ToolButton
        icon={LeftToRightListBulletIcon}
        label="Bullet list"
        on={s.bullet}
        onClick={() => run((c) => c.toggleBulletList())}
      />
      <ToolButton
        icon={LeftToRightListNumberIcon}
        label="Numbered list"
        on={s.ordered}
        onClick={() => run((c) => c.toggleOrderedList())}
      />
      <ToolButton
        icon={QuoteDownIcon}
        label="Quote"
        on={s.quote}
        onClick={() => run((c) => c.toggleBlockquote())}
      />
      <ToolButton
        icon={SourceCodeIcon}
        label="Code block"
        on={s.style === "code"}
        onClick={() => run((c) => c.toggleCodeBlock())}
      />
      <ToolButton
        icon={MinusSignIcon}
        label="Divider"
        onClick={() => run((c) => c.setHorizontalRule())}
      />
      <Divider />
      <input
        id={fileId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        multiple
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onImages(files);
        }}
      />
      <label
        htmlFor={fileId}
        title="Image (or paste / drop one)"
        className={cn(buttonClass, "cursor-pointer")}
      >
        <HugeiconsIcon icon={Image01Icon} size={16} strokeWidth={1.75} />
      </label>
    </div>
  );
}
