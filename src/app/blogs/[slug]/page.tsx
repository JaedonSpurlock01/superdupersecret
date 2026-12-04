import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CommentsSection } from "@/components/comments";
import Footer from "@/components/footer";
import { RevealStack } from "@/components/reveal-stack";
import { SectionRail } from "@/components/section-rail";
import { Badge } from "@/components/ui/badge";
import { getBlogBySlug } from "@/lib/blog";
import { formatPostDate } from "@/lib/blog-dates";
import { getPostOutline } from "@/lib/blog-outline";
import { getBlogPostStats } from "@/lib/blog-stats";
import { isDatabaseAvailable } from "@/lib/database-availability";
import { IS_DEV } from "@/lib/dev-fallback";
import { renderBlogMdx } from "@/lib/mdx/compile-blog-mdx";
import { BackToWritings, PostStats } from "./post-chrome";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogBySlug(slug);
  if (!post) return {};
  return { title: post.title, description: post.summary };
}

/** One post, in the home page's single column. */
export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await getBlogBySlug(slug);
  const content = post && renderBlogMdx(slug);
  if (!post || !content) notFound();

  const databaseAvailable = await isDatabaseAvailable();
  const stats = databaseAvailable ? await getBlogPostStats(slug) : null;
  // Localhost always shows comments: sample ones when there is no database.
  const showComments = databaseAvailable || IS_DEV;

  // The rail lists this post's own sections: its header, its top-level
  // headings and, when there are any, the comments.
  const sections = [
    { id: "post-info", label: "Info" },
    ...getPostOutline(post.content),
    ...(showComments ? [{ id: "comments", label: "Comments" }] : []),
  ];

  return (
    <>
      <main className="mx-auto min-h-screen max-w-[532px] px-4 pt-20 pb-20">
        {/* Fades in a block at a time, like the home page. */}
        <RevealStack className="flex flex-col">
          <BackToWritings key="back" slug={slug} />

          <header key="header" id="post-info" className="mt-8 scroll-mt-6">
            <h1
              id="post-title"
              tabIndex={-1}
              className="text-2xl font-semibold tracking-tight outline-none"
            >
              {post.title}
            </h1>
            <p className="mt-2 text-base leading-6 text-muted-foreground">
              {post.summary}
            </p>

            <p className="mt-4 flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
              <time dateTime={post.publishedAt}>
                {formatPostDate(post.publishedAt, "long")}
              </time>
              <span aria-hidden="true">·</span>
              <span>{post.readingMinutes} min read</span>
              {stats && (
                <PostStats
                  slug={slug}
                  viewCount={stats.viewCount}
                  commentCount={stats.commentCount}
                />
              )}
            </p>

            {post.tags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {post.tags.map((tag) => (
                  <Badge
                    key={tag}
                    variant="secondary"
                    className="rounded-sm border-0 bg-neutral-200 text-[10px] font-normal text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                  >
                    {tag}
                  </Badge>
                ))}
              </div>
            )}
          </header>

          <article
            key="article"
            className="blog-prose mt-8 border-t border-border pt-8 prose prose-neutral max-w-none dark:prose-invert prose-headings:tracking-tight prose-a:no-underline hover:prose-a:underline"
          >
            {content}
          </article>

          {showComments && <CommentsSection key="comments" slug={slug} />}

          <div key="footer" className="mt-16">
            <Footer />
          </div>
        </RevealStack>
      </main>

      <SectionRail sections={sections} />
    </>
  );
}
