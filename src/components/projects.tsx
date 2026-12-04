"use client";

import Image from "next/image";
import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { HighlightList } from "@/components/ui/highlight-list";
import { type Project, projects } from "@/lib/data/projects";
import { cn } from "@/lib/utils";
import Section from "./section";

/** The page a row opens: the project's site, else its repository. */
const hrefOf = (project: Project) => project.websiteUrl ?? project.githubUrl;

/** Preview size (px) and how far it sits from the cursor. */
const PREVIEW_W = 360;
const PREVIEW_H = 240;
const OFFSET = 20;
const EDGE = 8;

/**
 * Projects as a plain list: logo, name, one-line description. Hovering a row
 * with a mouse shows a preview card that trails the cursor. Rows with a page
 * link to it; the rest still highlight and preview, they just don't navigate.
 */
export default function Projects() {
  const preview = useCursorPreview();

  return (
    <Section title="PROJECTS">
      <div
        className="mt-8"
        onPointerMove={preview.move}
        onPointerLeave={preview.hide}
      >
        <HighlightList className="flex flex-col gap-5">
          {projects.map((project, i) => (
            <li key={project.title} onPointerEnter={(e) => preview.show(e, i)}>
              <ProjectRow project={project} />
            </li>
          ))}
        </HighlightList>
      </div>

      <PreviewCard active={preview.active} cardRef={preview.cardRef} />
    </Section>
  );
}

function ProjectRow({ project }: { project: Project }) {
  const href = hrefOf(project);

  const content = (
    <>
      {project.logo && (
        <>
          <ProjectLogo src={project.logo.light} className="dark:hidden" />
          <ProjectLogo src={project.logo.dark} className="hidden dark:block" />
        </>
      )}
      <span className="shrink-0 font-semibold">{project.title}</span>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">
        {project.description}
      </span>
      {href && (
        <svg
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="size-3 shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-foreground group-focus-visible:text-foreground"
        >
          <path d="M3.5 8.5l5-5M4.5 3.5h4v4" />
        </svg>
      )}
    </>
  );

  const row = "group flex items-center gap-2.5 text-base leading-6";

  if (!href) return <div className={cn(row, "cursor-default")}>{content}</div>;

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cn(
        row,
        "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      )}
    >
      {content}
    </a>
  );
}

function ProjectLogo({ src, className }: { src: string; className?: string }) {
  return (
    <Image
      src={src}
      alt=""
      width={20}
      height={20}
      unoptimized
      className={cn("size-5 shrink-0", className)}
    />
  );
}

/**
 * Tracks which row the mouse is over and moves the preview after the cursor.
 * The card eases toward its target every frame (written straight to the
 * style, no re-render), flipping to the other side of the cursor near the
 * window's edge. Touch input never shows it.
 */
function useCursorPreview() {
  const [active, setActive] = useState<number | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const target = useRef({ x: 0, y: 0 });
  const pos = useRef({ x: 0, y: 0 });
  const frame = useRef(0);
  const last = useRef(0);

  const place = (x: number, y: number) => {
    const card = cardRef.current;
    if (card) card.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  };

  const aim = (clientX: number, clientY: number) => {
    const right = clientX + OFFSET + PREVIEW_W > window.innerWidth - EDGE;
    const below = clientY + OFFSET + PREVIEW_H > window.innerHeight - EDGE;
    target.current = {
      x: right ? clientX - OFFSET - PREVIEW_W : clientX + OFFSET,
      y: below ? clientY - OFFSET - PREVIEW_H : clientY + OFFSET,
    };
  };

  const tick = (now: number) => {
    const dt = Math.min(now - last.current, 64);
    last.current = now;
    // Frame-rate independent ease: covers ~95% of the gap in ~160ms.
    const k = 1 - Math.exp(-dt / 55);
    const p = pos.current;
    const t = target.current;
    p.x += (t.x - p.x) * k;
    p.y += (t.y - p.y) * k;
    place(p.x, p.y);
    if (Math.abs(t.x - p.x) > 0.1 || Math.abs(t.y - p.y) > 0.1) {
      frame.current = requestAnimationFrame(tick);
    } else {
      frame.current = 0;
    }
  };

  const follow = () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      pos.current = { ...target.current };
      place(pos.current.x, pos.current.y);
      return;
    }
    if (frame.current) return;
    last.current = performance.now();
    frame.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return {
    active,
    cardRef,
    show: (e: PointerEvent, index: number) => {
      if (e.pointerType !== "mouse") return;
      aim(e.clientX, e.clientY);
      // Appearing: start at the cursor instead of gliding in from the last spot.
      if (active === null) {
        cancelAnimationFrame(frame.current);
        frame.current = 0;
        pos.current = { ...target.current };
        place(pos.current.x, pos.current.y);
      }
      setActive(index);
    },
    move: (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || active === null) return;
      aim(e.clientX, e.clientY);
      follow();
    },
    hide: () => setActive(null),
  };
}

/**
 * Every project's preview stacked in one card, so switching rows is a quick
 * crossfade and the images are already loaded. Portaled to <body>: the
 * section sits in a transformed wrapper that would otherwise trap `fixed`.
 */
function PreviewCard({
  active,
  cardRef,
}: {
  active: number | null;
  cardRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div
      ref={cardRef}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-50"
      style={{ width: PREVIEW_W, height: PREVIEW_H }}
    >
      <div
        className={cn(
          "relative size-full overflow-hidden rounded-lg bg-muted shadow-xl shadow-black/10 ring-1 ring-border transition-[opacity,scale] ease-(--ease-out) motion-reduce:scale-100",
          active === null
            ? "scale-95 opacity-0 duration-150"
            : "scale-100 opacity-100 duration-200",
        )}
      >
        {projects.map((project, i) => (
          <PreviewMedia
            key={project.title}
            project={project}
            visible={i === active}
          />
        ))}
      </div>
    </div>,
    document.body,
  );
}

function PreviewMedia({
  project,
  visible,
}: {
  project: Project;
  visible: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  // Only the shown video plays.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (visible) video.play().catch(() => {});
    else video.pause();
  }, [visible]);

  const { light, dark } = project.preview;

  let media: ReactNode;
  if (project.videoSrc) {
    media = (
      <video
        ref={videoRef}
        src={project.videoSrc}
        poster={light}
        muted
        loop
        playsInline
        preload="metadata"
        className="absolute inset-0 size-full object-cover object-top"
      />
    );
  } else {
    // Already the right size: served as is, not through the image optimizer.
    media = [
      { src: light, theme: dark && "light" },
      dark && { src: dark, theme: "dark" },
    ].map(
      (img) =>
        img && (
          <Image
            key={img.src}
            src={img.src}
            alt=""
            fill
            unoptimized
            className={cn(
              "object-cover object-top",
              img.theme === "light" && "dark:hidden",
              img.theme === "dark" && "hidden dark:block",
            )}
          />
        ),
    );
  }

  return (
    <div
      className={cn(
        "absolute inset-0 transition-opacity duration-150 ease-out",
        visible ? "opacity-100" : "opacity-0",
      )}
    >
      {media}
    </div>
  );
}
