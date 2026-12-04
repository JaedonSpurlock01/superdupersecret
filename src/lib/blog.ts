import matter from "gray-matter";
import readingTime from "reading-time";

export type BlogMetadata = {
  title: string;
  summary: string;
  publishedAt: string;
  tags: string[];
  updatedAt?: string;
};

export type BlogPost = BlogMetadata & {
  slug: string;
  content: string;
  lastModified: string;
  readingMinutes: number;
  wordCount: number;
};

export type BlogListItem = Omit<BlogPost, "content">;

/**
 * Post sources, bundled at build time. Workers have no filesystem, so posts
 * can't be read from content/blog at request time.
 */
const BLOG_SOURCES = import.meta.glob<string>("/content/blog/*.mdx", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** slug -> raw MDX source */
const BLOG_FILES = new Map(
  Object.entries(BLOG_SOURCES).map(([file, raw]) => [
    file.slice(file.lastIndexOf("/") + 1, -".mdx".length),
    raw,
  ]),
);

function toIsoDate(input: string | undefined): string {
  if (!input) return new Date(0).toISOString();
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return new Date(0).toISOString();
  return date.toISOString();
}

function parseBlogFile(raw: string, fallbackSlug: string) {
  const parsed = matter(raw);
  const data = parsed.data as Partial<BlogMetadata> & { subtitle?: string };
  const title = data.title?.trim();
  const summary = (data.summary ?? data.subtitle)?.trim();
  const publishedAt = toIsoDate(data.publishedAt);
  const tags = Array.isArray(data.tags)
    ? data.tags.map((tag) => String(tag).trim()).filter(Boolean)
    : [];
  const updatedAt = data.updatedAt ? toIsoDate(data.updatedAt) : undefined;

  if (!title || !summary) {
    throw new Error(
      "Invalid blog frontmatter. Expected `title` and `summary` strings.",
    );
  }

  const content = parsed.content.trim();
  const stats = readingTime(content);
  const wordCount = stats.words;
  const readingMinutes = Math.max(1, Math.ceil(stats.minutes));

  return {
    title,
    summary,
    publishedAt,
    tags,
    updatedAt,
    slug: fallbackSlug,
    content,
    wordCount,
    readingMinutes,
    lastModified: updatedAt ?? publishedAt,
  };
}

/**
 * Posts with `published: false` are unfinished: they live in the repo and the
 * admin, never on the site. Checked before anything else, since a draft may
 * still be missing the fields a live post needs.
 */
function isUnpublished(raw: string): boolean {
  return matter(raw).data.published === false;
}

export async function getAllBlogs(): Promise<BlogListItem[]> {
  const posts = [...BLOG_FILES]
    .filter(([, raw]) => !isUnpublished(raw))
    .map(([slug, raw]) => parseBlogFile(raw, slug));

  return posts
    .sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    )
    .map(({ content: _content, ...item }) => item);
}

export async function getBlogBySlug(slug: string): Promise<BlogPost | null> {
  const raw = BLOG_FILES.get(slug);
  if (raw === undefined || isUnpublished(raw)) return null;
  try {
    return parseBlogFile(raw, slug);
  } catch {
    return null;
  }
}
