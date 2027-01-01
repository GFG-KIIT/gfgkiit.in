import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { rsvpClosed } from "@/components/events/time";
import { formatWhen } from "@/lib/content";
import { getEvent } from "@/lib/content-db";
import { EventView } from "./View";

/** An event is drawn on its first visit and kept. After that only the RSVP waits for the visitor. */
export const instant = false;
/** No event is drawn at build time, for the reason given in memories/[slug]: a cancelled one would look alive again to one visitor after every change. Next refuses an empty list, so it gets one slug that isn't there. */
export const generateStaticParams = () => [{ slug: "none" }];

export async function generateMetadata({ params }: PageProps<"/events/[slug]">): Promise<Metadata> {
  const found = await read((await params).slug).catch(() => "away" as const);
  if (found === "away") return { title: "Give it a minute" };
  const event = found?.event;
  if (!event) return { title: "No such event" };
  return { title: event.title, description: `${event.cancelled ? "Cancelled. " : ""}${event.summary} ${formatWhen(event)}${event.venue ? `, ${event.venue}` : ""}.` };
}

async function load(slug: string) {
  "use cache";
  cacheLife("hours");
  const now = Date.now();
  const event = await getEvent(slug);
  return event && { event, over: Date.parse(event.endsAt) <= now, closed: rsvpClosed(event, now) };
}

/** The title and the page share one read. A title that fails takes the whole site's error page with it, so it stays quiet and leaves that to the page. */
const read = cache(load);

export default async function EventPage({ params }: PageProps<"/events/[slug]">) {
  const { slug } = await params;
  const found = await read(slug);
  if (!found) notFound();
  const { event, over, closed } = found;
  // Afterwards the ticket is torn and its page is the album. One that never happened has no album.
  if (over && event.cancelled) redirect("/events");
  if (over) redirect(`/memories/${slug}`);
  return <EventView event={event} closed={closed} />;
}
