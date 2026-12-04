import createMDX from "@next/mdx";
import type { NextConfig } from "next";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypePrettyCode from "rehype-pretty-code";
import rehypeSlug from "rehype-slug";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import { rehypePrettyCodeOptions } from "./src/lib/mdx/rehype-pretty-code-options";

const nextConfig: NextConfig = {
  pageExtensions: ["js", "jsx", "md", "mdx", "ts", "tsx"],
  async redirects() {
    return [
      // The post list lives in the home page's Writings section.
      { source: "/blogs", destination: "/#writings", permanent: true },
      // Books live on the home page shelf now.
      { source: "/books", destination: "/#books", permanent: true },
      // Spurlock Labs has its own site now.
      {
        source: "/spurlock-labs/:path*",
        destination: "https://spurlocklabs.com",
        permanent: true,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
};

// Blog posts are compiled here, at build time: Workers can't run the MDX
// compiler or Shiki's WebAssembly at request time.
const withMDX = createMDX({
  options: {
    remarkPlugins: [remarkFrontmatter, remarkGfm],
    rehypePlugins: [
      rehypeSlug,
      [rehypeAutolinkHeadings, { behavior: "append" }],
      [rehypePrettyCode, rehypePrettyCodeOptions],
    ],
  },
});

export default withMDX(nextConfig);
