import type { ChapterEvent } from "@/lib/content";
import { site } from "@/lib/content";
import { siteUrl } from "./env";

/** Every public page that isn't an event or an album. */
export const publicPages = [...site.nav.map((n) => n.href), "/join", "/certificates", "/privacy"];
export const absolute = (path: string) => `${siteUrl()}${path === "/" ? "" : path}`;

/**
 * The event as Google wants it. Says only what we know: no price, no end time when nobody gave us one,
 * and null when all we have is a month or a year, because a made-up day is worse than nothing.
 */
export function eventJsonLd(event: ChapterEvent) {
  if (event.precision === "month" || event.precision === "year") return null;
  const when = (iso: string) => (event.precision === "day" ? iso.slice(0, 10) : iso);
  const url = absolute(`/events/${event.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.summary,
    url,
    startDate: when(event.startsAt),
    ...(event.precision !== "start" && { endDate: when(event.endsAt) }),
    eventStatus: `https://schema.org/${event.cancelled ? "EventCancelled" : "EventScheduled"}`,
    ...(event.venue && {
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location: { "@type": "Place", name: event.venue, address: { "@type": "PostalAddress", streetAddress: "KIIT", addressLocality: site.place, addressRegion: "Odisha", addressCountry: "IN" } },
    }),
    organizer: { "@type": "Organization", name: site.longName, url: absolute("/") },
  };
}
