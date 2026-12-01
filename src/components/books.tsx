import { getAllBooks } from "@/lib/books";
import { BookShelf } from "./book-shelf";
import Section from "./section";

export default function Books() {
  return (
    <Section title="BOOKS">
      <div className="relative mt-8">
        <BookShelf books={getAllBooks()} />
      </div>
    </Section>
  );
}
