import type { MetadataRoute } from "next";
import { getAllBlogs } from "@/lib/blog";

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "https://jaedonspurlock.com";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticBase = [""];
  const staticRoutes = staticBase.map((route) => ({
    url: `${siteUrl}${route}`,
    lastModified: new Date().toISOString(),
  }));

  const posts = await getAllBlogs();
  const blogRoutes = posts.map((post) => ({
    url: `${siteUrl}/blogs/${post.slug}`,
    lastModified: post.lastModified,
  }));

  return [...staticRoutes, ...blogRoutes];
}
