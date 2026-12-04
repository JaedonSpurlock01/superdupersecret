import { getAllBlogs } from "@/lib/blog";
import Section from "./section";
import { WritingsList } from "./writings-list";

/** Every post, each opening its own page at /blogs/<slug>. */
export default async function Writings() {
  const posts = await getAllBlogs();

  return (
    <Section title="WRITINGS">
      <div className="relative mt-8">
        <WritingsList posts={posts} />
      </div>
    </Section>
  );
}
