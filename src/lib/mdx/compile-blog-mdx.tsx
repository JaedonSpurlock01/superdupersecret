import { compile } from "@mdx-js/mdx";
import type { MDXContent } from "mdx/types";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
// Not a real hook: it only returns a components map.
import { useMDXComponents as getMDXComponents } from "@/../mdx-components";

/**
 * Compiled post bodies. The MDX pipeline (and Shiki highlighting) runs at
 * build time through the MDX plugin configured in next.config.ts.
 */
const BLOG_MODULES = import.meta.glob<MDXContent>("/content/blog/*.mdx", {
  import: "default",
  eager: true,
});

/** Renders a bundled blog post body by slug, or null if there's no such post. */
export function renderBlogMdx(slug: string) {
  const Content = BLOG_MODULES[`/content/blog/${slug}.mdx`];
  if (!Content) return null;
  return <Content components={getMDXComponents({})} />;
}

/**
 * Throws if `source` isn't valid MDX. Used by the admin editor before it
 * commits a post; it only parses, so it runs inside a Worker.
 */
export async function checkBlogMdx(source: string) {
  await compile(source, { remarkPlugins: [remarkFrontmatter, remarkGfm] });
}
