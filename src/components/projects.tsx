"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HighlightList } from "@/components/ui/highlight-list";
import { useCursorPreview } from "@/components/ui/use-cursor-preview";
import { type Project, projects } from "@/lib/data/projects";
import { cn } from "@/lib/utils";
import Section from "./section";

/** The page a row opens: the project's site, else its repository. */
const hrefOf = (project: Project) => project.websiteUrl ?? project.githubUrl;

/** Preview size (px). */
const PREVIEW_W = 360;
const PREVIEW_H = 240;

/**
 * Projects as a plain list: logo, name, one-line description. Hovering a row
 * with a mouse shows a preview card that trails the cursor. Rows with a page
 * link to it; the rest still highlight and preview, they just don't navigate.
 */
export default function Projects() {
  const preview = useCursorPreview(PREVIEW_W);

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
