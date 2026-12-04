import type { GuestbookEntryJson } from "@/lib/guestbook/types";
import { GuestbookWall } from "./guestbook-wall";
import Section from "./section";

export default function Guestbook({
  entries,
}: {
  entries: GuestbookEntryJson[];
}) {
  return (
    <Section title="GUESTBOOK">
      <GuestbookWall initialEntries={entries} />
    </Section>
  );
}
