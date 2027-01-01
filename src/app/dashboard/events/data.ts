import "server-only";
import { after } from "next/server";
import { cache } from "react";
import { toLocalInput } from "@/components/dash/helpers";
import type { ChapterEvent, DomainSlug, EventKind, EventStop } from "@/content/types";
import { asSystem, type Tx } from "@/lib/db";
import { flushMail } from "@/lib/mail";
import { wired } from "@/lib/env";
import { asMe, getUserId, type Me } from "@/lib/session";
import { syncSheet } from "@/lib/sheets";

export type EventState = "draft" | "published" | "cancelled";
export type EventRow = {
  id: string; slug: string; title: string; kind: EventKind; domain: DomainSlug | null;
  startsAt: Date; endsAt: Date; precision: ChapterEvent["precision"] | null; venue: string | null; summary: string;
  details: string[]; bring: string[]; schedule: EventStop[]; seats: number | null;
  linkLabel: string | null; linkHref: string | null; state: EventState; rsvpClosesAt: Date | null;
  over: boolean;
  /** Nobody can book any more. The same rule as app.book(). */
  closed: boolean;
  /** Today in India, or going on right now. */
  today: boolean;
  /** Changes whenever something in the edit form changes. */
  seen: string;
};

/** Who turns an event's live switch: the president for the whole chapter's, and for a domain's own whoever runs it. The database has the same rule (app.guard_events). */
export const mayTurn = (me: Pick<Me, "access">, e: Pick<EventRow, "domain" | "state">) => e.state !== "cancelled" && (e.domain !== null || me.access === "president");

export const isId = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
/** Text from a search box, safe inside `ilike`. */
export const like = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

/** Everything the edit form saves, as a hash, so a form opened earlier can't undo somebody else's save. For a query with events as `e`. */
export const eventSeen = (tx: Tx) => tx`md5(jsonb_build_array(e.slug, e.title, e.kind, e.domain, e.starts_at, e.ends_at, e.precision, e.venue, e.summary, e.details, e.bring, e.schedule, e.seats, e.link_label, e.link_href, e.rsvp_closes_at, app.event_sheet(e.id))::text)`;

/** One event, for somebody who runs it: the core team, or the lead of its domain. They see its RSVPs, work its door and may change it. To anyone else it isn't in the dashboard. Once per request, however many parts of the page ask. */
export const loadEvent = cache(async (id: string): Promise<EventRow | null> => {
  if (!isId(id) || !(await getUserId())) return null;
  const [row] = await asMe((tx) => tx<EventRow[]>`
    select e.id, e.slug, e.title, e.kind, e.domain, e.starts_at as "startsAt", e.ends_at as "endsAt", e.precision, e.venue, e.summary,
      e.details, e.bring, e.schedule, e.seats, e.link_label as "linkLabel", e.link_href as "linkHref", e.state, e.rsvp_closes_at as "rsvpClosesAt",
      e.ends_at <= now() as over, coalesce(e.rsvp_closes_at, e.ends_at) <= now() as closed,
      e.ends_at > now() and (e.starts_at at time zone 'Asia/Kolkata')::date <= (now() at time zone 'Asia/Kolkata')::date as today,
      ${eventSeen(tx)} as seen
    from events e where e.id = ${id} and app.runs_event(e.id) and app.hosts(e.domain)`);
  return row ?? null;
});

export type Counts = { going: number; waiting: number; inside: number; cancelled: number };
/** Only means something for someone who runs the event. For anyone else the database hides every row, and the answer is zero. */
export const loadCounts = cache(async (id: string): Promise<Counts> => {
  const [row] = await asMe((tx) => tx<Counts[]>`
    select count(*) filter (where status = 'going')::int as going, count(*) filter (where status = 'waitlist')::int as waiting,
      count(*) filter (where checked_in_at is not null)::int as inside, count(*) filter (where status = 'cancelled')::int as cancelled
    from rsvps where event_id = ${id}`);
  return row;
});

/** Who booked a cancelled event and hasn't been mailed about it, because the day's mail ran out or their mail came too late to be worth sending. */
export async function loadUntold(event: EventRow): Promise<string[]> {
  if (event.state !== "cancelled") return [];
  // Then nobody was, and it only matters until the day has passed.
  if (!wired.mailsPeople()) return event.over ? [] : (await asMe((tx) => tx<{ email: string }[]>`select email from rsvps where event_id = ${event.id} and status in ('going', 'waitlist') and email is not null order by lower(email)`)).map((r) => r.email);
  // asSystem: nobody may read the mail queue. These are the addresses this person already sees in the event's list.
  const rows = await asSystem((tx) => tx<{ email: string }[]>`
    select r.email from rsvps r join mail_queue q on q.dedupe_key = 'event_cancelled:' || r.id || ':' || r.code
    where r.event_id = ${event.id} and r.email is not null and (q.sent_at is null or q.last_error = 'not_needed') order by lower(r.email)`);
  return rows.map((r) => r.email);
}

/** Sends what the database queued and refreshes the event's Sheet, once the person has their answer. Neither can make the action fail. */
export const afterwards = (eventId: string) => after(() => Promise.allSettled([flushMail(), syncSheet(eventId)]));

/** Public components read the date out of the text, so it has to be on an Indian clock already. */
export const indian = (at: Date) => `${toLocalInput(at)}:00+05:30`;
/** The shape the public ticket takes. */
export const asTicket = (e: EventRow): ChapterEvent => ({
  slug: e.slug, title: e.title, kind: e.kind, domain: e.domain ?? undefined,
  startsAt: indian(e.startsAt), endsAt: indian(e.endsAt), precision: e.precision ?? undefined,
  venue: e.venue ?? undefined, summary: e.summary, seats: e.seats ?? undefined, cancelled: e.state === "cancelled" || undefined,
});
/** And everything its page shows. */
export const asEvent = (e: EventRow): ChapterEvent => ({
  ...asTicket(e), details: e.details, bring: e.bring, ...(e.schedule.length && { schedule: e.schedule }), ...(e.linkLabel && e.linkHref && { link: { label: e.linkLabel, href: e.linkHref } }),
  rsvpClosesAt: e.rsvpClosesAt ? indian(e.rsvpClosesAt) : undefined,
});
