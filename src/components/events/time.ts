import type { ChapterEvent, EventKind } from "@/lib/content";

const HOUR = 36e5;
export const hoursLong = (e: ChapterEvent) => (Date.parse(e.endsAt) - Date.parse(e.startsAt)) / HOUR;
/** Hour of the day in India, 0 to 24. India has no daylight saving, so the offset is fixed. */
export const hourOfDay = (iso: string) => (Date.parse(iso) / HOUR + 5.5) % 24;

export function howLong(e: ChapterEvent) {
  const h = hoursLong(e);
  if (h >= 36) return `${Math.ceil(h / 24)} days`;
  if (h < 2 && h !== 1) return `${Math.round(h * 60)} minutes`;
  if (h === 1) return "1 hour";
  const whole = Math.floor(h), minutes = Math.round((h - whole) * 60);
  if (minutes === 30) return `${whole}½ hours`;
  return minutes ? `${whole} h ${minutes} min` : `${whole} hours`;
}

const parts = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
export function dateParts(iso: string) {
  const get = (type: string) => parts.formatToParts(new Date(iso)).find((p) => p.type === type)?.value ?? "";
  return { day: get("day"), month: get("month"), weekday: get("weekday") };
}

export const kinds: Record<EventKind, [one: string, many: string]> = {
  hackathon: ["Hackathon", "Hackathons"],
  workshop: ["Workshop", "Workshops"],
  contest: ["Contest", "Contests"],
  talk: ["Talk", "Talks"],
  fest: ["Fest", "Fests"],
  orientation: ["Orientation", "Orientations"],
  recruitment: ["Recruitment drive", "Recruitment drives"],
};
/** Booking can stop before the event does. The event's own page and the database check again; this only picks a label. */
export const rsvpClosed = (e: ChapterEvent, now: number) => Boolean(e.rsvpClosesAt && Date.parse(e.rsvpClosesAt) <= now);
export const needsTeam = (kind: EventKind) => kind === "hackathon" || kind === "contest";

/** Months from January of `year` to this date in India, with the day as a fraction. A date known only by its month sits in the middle of it. */
export function monthsSince(year: number, e: ChapterEvent) {
  const d = new Date(Date.parse(e.startsAt) + 5.5 * HOUR);
  const day = e.precision === "month" ? 0.5 : (d.getUTCDate() - 1) / 31;
  return Math.round(((d.getUTCFullYear() - year) * 12 + d.getUTCMonth() + day) * 100) / 100;
}
export const yearOf = (iso: string) => new Date(Date.parse(iso) + 5.5 * HOUR).getUTCFullYear();
