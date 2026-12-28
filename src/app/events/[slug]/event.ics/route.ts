import { site } from "@/lib/content";
import { getEvent } from "@/lib/content-db";

/** Next refuses an empty list, so an empty calendar gets one slug that isn't there. */
/** Drawn when somebody asks, like the event's page: a file made at build time could still hold the old hour. */
export const generateStaticParams = () => [{ slug: "none" }];

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");
const safe = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");

/** One event as a calendar file. Works with phones, Google Calendar and Outlook. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEvent(slug);
  if (!event || event.precision) return new Response("No such event", { status: 404 });
  const body = [
    "BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${site.name}//Events//EN`, "BEGIN:VEVENT",
    `UID:${event.slug}@gfg-kiit`, `DTSTAMP:${stamp(event.startsAt)}`, `DTSTART:${stamp(event.startsAt)}`, `DTEND:${stamp(event.endsAt)}`,
    `SUMMARY:${safe(event.title)}`, ...(event.venue ? [`LOCATION:${safe(event.venue)}`] : []), `DESCRIPTION:${safe(event.summary)}`, ...(event.cancelled ? ["STATUS:CANCELLED"] : []),
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="${event.slug}.ics"` } });
}
