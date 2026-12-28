import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { Suspense } from "react";
import { EventLists, FilteredEvents } from "@/components/events/EventFilter";
import { TornTicket, UpcomingTicket } from "@/components/events/Ticket";
import { rsvpClosed, yearOf } from "@/components/events/time";
import s from "@/components/events/events.module.css";
import { MetalFirst } from "@/components/metal/MetalFirst";
import { site } from "@/lib/content";
import { getAlbums, getPastEvents, getUpcomingEvents, untilNextIsOver } from "@/lib/content-db";

export const metadata: Metadata = { title: "Events", description: "What's coming up at GFG KIIT, how to get a seat, and what happened at the last ones." };

async function calendar() {
  "use cache";
  const now = Date.now();
  const [upcoming, past, albums] = await Promise.all([getUpcomingEvents(now), getPastEvents(now), getAlbums(now)]);
  cacheLife(untilNextIsOver(upcoming, now));
  return { upcoming: upcoming.map((event) => ({ event, closed: rsvpClosed(event, now) })), past, photos: Object.fromEntries(albums.map((a) => [a.slug, a.photos.length])) };
}

export default async function EventsPage() {
  const { upcoming, past, photos } = await calendar();
  const lists = {
    instagram: site.socials.find((x) => x.label === "Instagram")?.href,
    upcoming: upcoming.map(({ event: e, closed }) => ({ slug: e.slug, kind: e.kind, year: yearOf(e.startsAt), off: e.cancelled, node: <UpcomingTicket event={e} closed={closed} /> })),
    past: past.map((e) => ({ slug: e.slug, kind: e.kind, year: yearOf(e.startsAt), node: <TornTicket event={e} photos={photos[e.slug]} /> })),
  };
  return (
    <main id="main">
      <header className={`studio wrap ${s.head}`}>
        <h1 className="t-hero">Pick a ticket</h1>
        <p className="t-lead">What&apos;s coming up is on top, still in one piece. Everything we&apos;ve already held is torn, and the stubs open the photos.</p>
        <MetalFirst shape="ticket" className={s.headMetal} />
      </header>
      <Suspense fallback={<EventLists {...lists} />}>
        <FilteredEvents {...lists} />
      </Suspense>
    </main>
  );
}
