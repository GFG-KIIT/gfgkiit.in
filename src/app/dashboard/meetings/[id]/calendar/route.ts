import { callLink } from "@/components/dash-meetings/words";
import { isId } from "@/components/dash-tasks/shared";
import { mayEnter } from "@/lib/access";
import { siteUrl } from "@/lib/env";
import { asMe, getMe } from "@/lib/session";

const stamp = (at: Date) => at.toISOString().replace(/[-:]|\.\d{3}/g, "");
const safe = (text: string) => text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r\n?|\n/g, "\\n");
/** Calendar files allow 75 bytes a line. Longer ones go on after a line break and a space. */
function fold(line: string) {
  let out = "", size = 0;
  for (const letter of line) {
    const bytes = Buffer.byteLength(letter);
    if (size + bytes > 74) { out += "\r\n "; size = 1; }
    out += letter;
    size += bytes;
  }
  return out;
}

/** One meeting as a calendar file. The layout's check doesn't cover route handlers, so this asks for itself, and the database decides which meetings exist for this person. */
export async function GET(_: Request, { params }: RouteContext<"/dashboard/meetings/[id]/calendar">) {
  const { id } = await params;
  const me = await getMe();
  const nothing = () => new Response("No such meeting", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  if (!me || !mayEnter(me, "meetings") || !isId(id)) return nothing();
  const [m] = await asMe((tx) => tx<{ title: string; at: Date; long: number; place: string | null; link: string | null; agenda: string | null }[]>`select title, starts_at as at, long, place, link, agenda from meetings where id = ${id}`);
  if (!m) return nothing();
  const link = callLink(m.link), where = [m.place, link?.href].filter(Boolean).join(", ");
  const body = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GFG KIIT//Meetings//EN", "BEGIN:VEVENT",
    `UID:meeting-${id}@gfg-kiit`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(m.at)}`, `DTEND:${stamp(new Date(m.at.getTime() + m.long * 60_000))}`, `SUMMARY:${safe(m.title)}`,
    where && `LOCATION:${safe(where)}`, `URL:${link?.href ?? `${siteUrl()}/dashboard/meetings/${id}`}`, m.agenda && `DESCRIPTION:${safe(m.agenda)}`,
    "END:VEVENT", "END:VCALENDAR", "",
  ].filter((line) => typeof line === "string").map(fold).join("\r\n");
  return new Response(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="meeting.ics"', "Cache-Control": "private, no-store" } });
}
