import type { Metadata } from "next";
import About from "@/components/about";
import Books from "@/components/books";
import Footer from "@/components/footer";
import Guestbook from "@/components/guestbook";
import Info from "@/components/info";
import Music from "@/components/music";
import Projects from "@/components/projects";
import { RevealStack } from "@/components/reveal-stack";
import { SectionRail } from "@/components/section-rail";
import Work from "@/components/work";
import Writings from "@/components/writings";
import { getBlogBySlug } from "@/lib/blog";
import { isValidBlogSlug } from "@/lib/comments/slug";
import { getGuestbookEntries } from "@/lib/guestbook/entries";
import { getFavoriteTracks } from "@/lib/music";

type HomeProps = {
  searchParams: Promise<{ post?: string | string[] }>;
};

/** A link to a post (`/?post=<slug>`) previews as that post. */
export async function generateMetadata({
  searchParams,
}: HomeProps): Promise<Metadata> {
  const { post: slug } = await searchParams;
  if (typeof slug !== "string" || !isValidBlogSlug(slug)) return {};
  const post = await getBlogBySlug(slug);
  if (!post) return {};
  return { title: post.title, description: post.summary };
}

export default async function Home() {
  const [tracks, guestbook] = await Promise.all([
    getFavoriteTracks(),
    getGuestbookEntries(),
  ]);

  const sections = [
    { id: "about", label: "About", content: <About /> },
    { id: "work", label: "Work", content: <Work /> },
    { id: "projects", label: "Projects", content: <Projects /> },
    { id: "writings", label: "Writings", content: <Writings /> },
    { id: "books", label: "Books", content: <Books /> },
    ...(tracks.length > 0
      ? [{ id: "music", label: "Music", content: <Music tracks={tracks} /> }]
      : []),
    // Climbing (src/components/climbing.tsx) is hidden for now.
    // Needs the database; without it the section simply isn't there.
    ...(guestbook
      ? [
          {
            id: "guestbook",
            label: "Guestbook",
            content: <Guestbook entries={guestbook} />,
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="min-h-screen px-4 flex flex-col gap-16 pt-20 pb-20 max-w-[532px] mx-auto">
        <div className="hero-card">
          <Info />
        </div>

        <RevealStack className="flex flex-col gap-16">
          {sections.map((section) => (
            <div key={section.id} id={section.id} className="scroll-mt-6">
              {section.content}
            </div>
          ))}
        </RevealStack>

        <Footer />
      </div>

      <SectionRail
        sections={sections.map(({ id, label }) => ({ id, label }))}
      />
    </>
  );
}
