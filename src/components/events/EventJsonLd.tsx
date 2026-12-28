import type { ChapterEvent } from "@/lib/content";
import { eventJsonLd } from "@/lib/seo";

/** Lets Google show an upcoming event with its date and place. Mount it once on the event's page. */
export function EventJsonLd({ event }: { event: ChapterEvent }) {
  const facts = eventJsonLd(event);
  if (!facts) return null;
  // A title with "</script>" in it must not be able to end this tag.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(facts).replace(/</g, "\\u003c") }} />;
}
