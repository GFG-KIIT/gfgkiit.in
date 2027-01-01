import "server-only";
import type { EventKind } from "@/content/types";
import { asPublic, asSystem } from "@/lib/db";
import { wired } from "@/lib/env";
import { asMe } from "@/lib/session";

/** Never cached: seats and closing times are only worth saying while they're true. */
export type LiveEvent = { id: string; kind: EventKind; state: "published" | "cancelled"; seats: number | null; left: number | null; closed: boolean; over: boolean };
export async function getLiveEvent(slug: string): Promise<LiveEvent | null> {
  const [row] = await asPublic((tx) => tx<LiveEvent[]>`
    select id, kind, state, seats, app.seats_left(id) as left,
      now() >= coalesce(rsvp_closes_at, ends_at) as closed, now() >= ends_at as over
    from events where slug = ${slug} and state <> 'draft'`);
  return row ?? null;
}

export type MyPlace = { code: string; name: string; status: "going" | "waitlist" | "cancelled"; checkedIn: boolean };
/** The signed-in person's own place here, and what they typed last time, so they don't type it twice. */
export async function getMyPlace(eventId: string) {
  return asMe(async (tx) => {
    const [place] = await tx<MyPlace[]>`
      select code, name, status, checked_in_at is not null as "checkedIn" from rsvps where event_id = ${eventId} and person_id = app.me() order by created_at desc limit 1`;
    const [me] = await tx<{ year: number | null; branch: string | null; lastYear: string | null }[]>`
      select p.year, r.branch, r.year as "lastYear" from people p
      left join lateral (select branch, year from rsvps where person_id = p.id and branch is not null order by created_at desc limit 1) r on true where p.id = app.me()`;
    return { place: place ?? null, ...me };
  });
}

export const looksLikeCode = (code: string) => /^[0-9a-f]{32}$/.test(code);
export type Pass = {
  eventId: string; name: string; status: "going" | "waitlist" | "cancelled"; checkedInAt: string | null;
  title: string; slug: string; startsAt: string; endsAt: string; precision: "start" | "day" | "month" | "year" | null; venue: string | null; calledOff: boolean; over: boolean;
};
/** asSystem, because whoever holds the code may see the pass, signed in or not. The code is 122 random bits. No email comes back, and cleared passes don't open. */
export async function getPass(code: string): Promise<Pass | null> {
  if (!wired.database() || !looksLikeCode(code)) return null;
  const [row] = await asSystem((tx) => tx<(Omit<Pass, "startsAt" | "endsAt" | "checkedInAt"> & { startsAt: Date; endsAt: Date; checkedInAt: Date | null })[]>`
    select e.id as "eventId", r.name, r.status, r.checked_in_at as "checkedInAt", e.title, e.slug, e.starts_at as "startsAt", e.ends_at as "endsAt",
      e.precision, e.venue, e.state = 'cancelled' as "calledOff", e.ends_at <= now() as over
    from rsvps r join events e on e.id = r.event_id where r.code = ${code} and r.email is not null and e.state <> 'draft'`);
  return row ? { ...row, startsAt: row.startsAt.toISOString(), endsAt: row.endsAt.toISOString(), checkedInAt: row.checkedInAt?.toISOString() ?? null } : null;
}
