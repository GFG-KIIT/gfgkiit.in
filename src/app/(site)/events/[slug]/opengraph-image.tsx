import { type ChapterEvent, formatDay, formatTime } from "@/lib/content";
import { getEvent } from "@/lib/content-db";
import { contentType, size, socialCard } from "@/lib/social-card";

export const alt = "The event's name and date beside a ticket bent from chrome";
export { contentType, size };

const month = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "Asia/Kolkata" });
const year = new Intl.DateTimeFormat("en-IN", { year: "numeric", timeZone: "Asia/Kolkata" });

/** What's printed on the ticket: "14 Mar" over "Sat, 6 pm", or as much of that as we know. */
function printed(e: ChapterEvent): [string, string] {
  const start = new Date(e.startsAt);
  if (e.precision === "year") return [year.format(start), ""];
  if (e.precision === "month") return [month.format(start), year.format(start)];
  const [weekday, date] = formatDay(e.startsAt).split(", ");
  const last = formatDay(e.endsAt).split(", ")[1];
  if (e.precision === "day") return [date, last === date ? weekday : `to ${last}`];
  return [date, `${weekday}, ${formatTime(e.startsAt)}`];
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const event = await getEvent((await params).slug);
  if (!event) return new Response(null, { status: 404 });
  return socialCard({ shape: "ticket", title: event.title, lines: [event.cancelled ? "Called off" : event.venue], stub: event.cancelled ? undefined : printed(event) });
}
