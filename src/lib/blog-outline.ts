import GithubSlugger from "github-slugger";

export type OutlineHeading = { id: string; label: string };

/** Markdown inline syntax down to the text a reader sees. */
function plainText(markdown: string) {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .trim();
}

/**
 * A post's top-level headings, with the ids rehype-slug gives them (see
 * next.config.ts). Every heading goes through the slugger in order, as
 * rehype-slug does, so repeated titles get the same "-1", "-2" suffixes.
 */
export function getPostOutline(source: string): OutlineHeading[] {
  const slugger = new GithubSlugger();
  const headings: (OutlineHeading & { depth: number })[] = [];
  let inFence = false;

  for (const line of source.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!match) continue;
    const label = plainText(match[2]);
    headings.push({ depth: match[1].length, id: slugger.slug(label), label });
  }

  const top = Math.min(...headings.map((heading) => heading.depth));
  return headings
    .filter((heading) => heading.depth === top)
    .map(({ id, label }) => ({ id, label }));
}
