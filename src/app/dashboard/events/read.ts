import { text, toLines } from "@/components/dash/helpers";
import { slugFrom } from "@/components/dash-events/slug";
import type { EventStop } from "@/content/types";

const kinds = ["workshop", "contest", "talk", "hackathon", "fest", "orientation", "recruitment"];
const precisions = ["start", "day", "month", "year"];
const DAY = 864e5;
const time = (iso: string) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\+05:30$/.test(iso) ? Date.parse(iso) : NaN);

/** The id out of a Sheet's address, or an id pasted on its own. Null when it is neither. */
export function sheetId(pasted: string) {
  const id = pasted.match(/^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{20,100})(?:[/?#]|$)/)?.[1] ?? pasted;
  return /^[A-Za-z0-9_-]{20,100}$/.test(id) ? id : null;
}

/**
 * The event form, checked. Every message says how to fix the field it sits under.
 * The domain isn't read here, because who is asking decides it.
 */
export function readEvent(data: FormData) {
  const errors: Record<string, string> = {};
  const say = (name: string, message: string) => void (errors[name] ??= message);
  const word = (name: string, max: number, missing?: string) => {
    const value = text(data, name);
    if (!value && missing) say(name, missing);
    if (value.length > max) say(name, `Keep it under ${max} characters. It's ${value.length} now.`);
    return value;
  };

  const title = word("title", 100, "Give it a name.");
  const slug = text(data, "slug") || slugFrom(title);
  if (title && !/^[a-z0-9][a-z0-9-]{1,60}$/.test(slug)) say("slug", "Use small letters, numbers and dashes, at least two of them.");
  const kind = text(data, "kind");
  if (!kinds.includes(kind)) say("kind", "Pick what kind of event it is.");
  const precision = text(data, "precision");
  if (precision && !precisions.includes(precision)) say("precision", "Pick one from the list.");

  const starts = text(data, "starts"), ends = text(data, "ends"), closes = text(data, "closes");
  const from = time(starts), to = time(ends), closing = time(closes);
  if (Number.isNaN(from)) say("starts", "Say when it starts, date and time.");
  if (Number.isNaN(to)) say("ends", "Say when it ends, date and time.");
  else if (to <= from) say("ends", "This is before it starts. Pick a later time.");
  else if (to - from > 31 * DAY) say("ends", "That's more than a month long. Check the dates.");
  if (precision === "year" && to > Date.now()) say("precision", "Only the year is enough for a past event. For one that's coming up, give at least the month.");
  if (closes && Number.isNaN(closing)) say("closes", "Pick a date and a time, or clear both.");
  else if (closing > to) say("closes", "This is after the event ends. Pick an earlier time.");

  const venue = word("venue", 120);
  const summary = word("summary", 300, "Say in a line what people will do there.");
  const details = toLines(text(data, "details")), bring = toLines(text(data, "bring"));
  if (details.join("").length > 6000) say("details", "That's a lot to read. Keep it under 6,000 characters.");
  if (bring.length > 20 || bring.some((b) => b.length > 120)) say("bring", "Keep it to 20 short lines.");

  const seatsText = text(data, "seats");
  const seats = seatsText ? Number(seatsText) : null;
  if (seats !== null && !(Number.isInteger(seats) && seats >= 1 && seats <= 5000)) say("seats", "Type a whole number from 1 to 5000, or leave it empty for no limit.");

  const linkLabel = word("linkLabel", 60), linkHref = word("linkHref", 500);
  if (linkHref && !(/^https:\/\//.test(linkHref) && URL.canParse(linkHref))) say("linkHref", "Paste the whole address, starting with https://");
  if (linkLabel && !linkHref) say("linkHref", "Paste where it leads, or clear the words.");
  if (linkHref && !linkLabel) say("linkLabel", "Say what it opens, such as \"Watch the recording\".");

  const pasted = text(data, "sheet"), sheet = pasted ? sheetId(pasted) : null;
  if (pasted && !sheet) say("sheet", "That isn't a Google Sheet's address. Open the sheet and copy the address from the top of the browser.");

  // Each stop has its own fields, named by a key. `stops` holds the keys in the order they are shown.
  const schedule: EventStop[] = [];
  for (const key of text(data, "stops").split(",").filter((k) => /^\d{1,4}$/.test(k)).slice(0, 60)) {
    const name = `stop-${key}`;
    const clock = text(data, `${name}-time`), day = Number(text(data, `${name}-day`) || 1);
    const stop = { title: word(`${name}-title`, 100, "Say what happens."), note: word(`${name}-note`, 240, "Add a few words about it.") };
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock) || !(Number.isInteger(day) && day >= 1 && day <= 32)) { say(`${name}-time`, "Say when it starts."); continue; }
    if (Number.isNaN(from)) continue;
    // Stops are kept as a day and a clock time, so they follow when the event moves to another date.
    const at = `${new Date(Date.parse(`${starts.slice(0, 10)}T00:00:00Z`) + (day - 1) * DAY).toISOString().slice(0, 10)}T${clock}:00+05:30`;
    if (Date.parse(at) < from) say(`${name}-time`, "This is before the event starts.");
    else if (Date.parse(at) > to) say(`${name}-time`, "This is after the event ends.");
    else if (schedule.length && Date.parse(at) < Date.parse(schedule[schedule.length - 1].at)) say(`${name}-time`, "This is earlier than the stop above it. Move it up, or fix the time.");
    schedule.push({ at, ...stop });
  }

  return {
    errors,
    slug,
    sheet,
    row: {
      title, kind, starts_at: starts, ends_at: ends, precision: precision || null, venue: venue || null, summary, details, bring, seats,
      link_label: linkLabel || null, link_href: linkHref || null, rsvp_closes_at: closes || null,
    },
    schedule,
  };
}
