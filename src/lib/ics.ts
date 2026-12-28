import { siteUrl } from "./env";

export type IcsEvent = { slug: string; title: string; startsAt: string; endsAt: string; venue?: string | null; summary?: string };

const stamp = (when: string | Date) => new Date(when).toISOString().replace(/[-:]|\.\d{3}/g, "");
const safe = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r\n?|\n/g, "\\n");
/** Calendar files allow 75 bytes a line, and a letter must not be cut in half. */
function fold(line: string) {
  const parts: string[] = [];
  let part = "", size = 0;
  for (const letter of line) {
    const bytes = Buffer.byteLength(letter);
    if (size + bytes > 74) { parts.push(part); part = ""; size = 0; }
    part += letter; size += bytes;
  }
  return [...parts, part].join("\r\n ");
}

/** One event as a calendar file. It links to the event and never to the pass, because people share calendars and whoever holds a pass holds the place. */
export function ics(e: IcsEvent, now = new Date()) {
  const link = `${siteUrl()}/events/${e.slug}`;
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GFG KIIT//Events//EN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    // The same name for the same event everywhere, so adding it twice changes one entry and doesn't make two.
    `UID:${e.slug}@gfg-kiit`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(e.startsAt)}`, `DTEND:${stamp(e.endsAt)}`,
    `SUMMARY:${safe(e.title)}`, ...(e.venue ? [`LOCATION:${safe(e.venue)}`] : []), `DESCRIPTION:${safe([e.summary, link].filter(Boolean).join("\n"))}`, `URL:${link}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].map(fold).join("\r\n");
}
