import "server-only";
import { notFound } from "next/navigation";
import type { Question } from "@/components/join/words";
import type { Tx } from "@/lib/db";
import { asMe } from "@/lib/session";

export type Drive = {
  id: string; slug: string; title: string; intro: string; opensAt: Date; closesAt: Date; domains: string[]; questions: Question[];
  state: "draft" | "open" | "closed" | "released";
  /** Taking applications this second. */
  taking: boolean;
  /** Its closing time has passed, whether or not anyone pressed Close. */
  over: boolean;
};
export async function findDrive(slug: string): Promise<Drive> {
  const [drive] = await asMe((tx) => tx<Drive[]>`
    select id, slug, title, intro, opens_at as "opensAt", closes_at as "closesAt", domains, questions, state,
      state = 'open' and now() >= opens_at and now() < closes_at as taking, now() >= closes_at as over
    from drives where slug = ${slug}`);
  if (!drive) notFound();
  return drive;
}
export type DriveState = Pick<Drive, "state" | "taking" | "over">;
/** Until then people can still change their domain, and a decision would travel with them. */
export const canDecide = (d: DriveState) => d.state === "closed" || (d.state === "open" && d.over);

export type Stage = "applied" | "interview" | "withdrawn";
export type Decision = "undecided" | "yes" | "no";
export type Applicant = {
  id: string; name: string | null; domain: string; stage: Stage; sentAt: Date;
  /** Your own score, how many people gave one, and the average. The average stays null until you’ve given yours. */
  mine: number | null; given: number; average: number | null;
  decision: Decision; startsAt: Date | null;
};

/**
 * One select for every list, so nobody forgets a rule: row level security gives a lead their own domain only,
 * your own application never shows, and an average is hidden until your score is in. Never sort by a hidden average either.
 */
const applicants = (tx: Tx, drive: string) => tx`
  select a.id, p.name, a.domain, a.stage, a.created_at as "sentAt", mine.score as mine, all_scores.given,
    case when mine.score is not null then all_scores.average end as average,
    coalesce(r.decision, 'undecided') as decision, s.starts_at as "startsAt"
  from applications a
  left join people p on p.id = a.person_id
  left join scores mine on mine.application_id = a.id and mine.by_person = app.me()
  left join lateral (select count(*)::int as given, round(avg(score), 1)::float as average from scores x where x.application_id = a.id) all_scores on true
  left join reviews r on r.application_id = a.id
  left join slots s on s.id = a.slot_id
  where a.drive_id = ${drive} and a.person_id <> (select app.me())`;

export type Show = "" | "applied" | "interview" | "withdrawn" | "all";
export const shows: readonly Show[] = ["", "applied", "interview", "withdrawn", "all"];
export type Filter = { show: Show; domain: string; q: string };

export const listApplicants = (drive: string, { show, domain, q }: Filter, per: number, page: number) => asMe(async (tx) => {
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const inDomain = tx`(${domain} = '' or domain = ${domain}) and (${q} = '' or name ilike ${like})`;
  const [counts] = await tx<{ unread: number; applied: number; interview: number; withdrawn: number; every: number }[]>`
    with list as (${applicants(tx, drive)})
    select count(*) filter (where mine is null and stage <> 'withdrawn')::int as unread, count(*) filter (where stage = 'applied')::int as applied,
      count(*) filter (where stage = 'interview')::int as interview, count(*) filter (where stage = 'withdrawn')::int as withdrawn, count(*)::int as every
    from list where ${inDomain}`;
  const rows = await tx<Applicant[]>`
    with list as (${applicants(tx, drive)})
    select * from list where ${inDomain} and case ${show} when '' then mine is null and stage <> 'withdrawn' when 'all' then true else stage::text = ${show} end
    order by "sentAt", id limit ${per} offset ${(page - 1) * per}`;
  return { counts, rows };
});

/** Everyone still in, for inviting, deciding and releasing. */
export const everyone = (drive: string, domain = "") => asMe((tx) => tx<Applicant[]>`
  with list as (${applicants(tx, drive)})
  select * from list where stage <> 'withdrawn' and (${domain} = '' or domain = ${domain}) order by domain, average desc nulls last, "sentAt", id`);

/** The oldest application you haven’t scored, leaving out the one you’re looking at. */
export async function nextUnread(tx: Tx, drive: string, domain: string, not?: string) {
  const [row] = await tx<{ id: string; left: number }[]>`
    with list as (${applicants(tx, drive)})
    select id, count(*) over ()::int as left from list
    where mine is null and stage <> 'withdrawn' and (${domain} = '' or domain = ${domain}) and id is distinct from ${not ?? null}::uuid
    order by "sentAt", id limit 1`;
  return row ?? null;
}

export type Reading = Applicant & { year: number | null; avatar: string | null; answers: Record<string, string>; email: string | null; place: string | null };
export const readApplication = (drive: string, id: string) => asMe(async (tx) => {
  const [row] = await tx<Reading[]>`
    with list as (${applicants(tx, drive)})
    select list.*, p.year, p.avatar, a.answers, v.email, s.place
    from list join applications a on a.id = list.id left join people p on p.id = a.person_id
    left join people_private v on v.person_id = a.person_id left join slots s on s.id = a.slot_id where list.id = ${id}`;
  if (!row) return null;
  const [own] = await tx<{ note: string | null }[]>`select note from scores where application_id = ${id} and by_person = app.me()`;
  // The others' scores aren’t even asked for until yours is in.
  const others = row.mine === null ? [] : await tx<{ who: string | null; score: number; note: string | null }[]>`
    select p.name as who, x.score, x.note from scores x left join people p on p.id = x.by_person
    where x.application_id = ${id} and x.by_person <> app.me() order by p.name`;
  return { ...row, note: own?.note ?? "", others };
});

export type SlotRow = { id: string; domain: string; startsAt: Date; minutes: number; place: string; roomFor: number; day: string; state: "past" | "now" | "next"; people: { id: string | null; name: string | null }[] };
/** Interview times with who’s in them. `day` is a date on an Indian calendar. */
export const listSlots = (drive: string, domain: string) => asMe((tx) => tx<SlotRow[]>`
  select s.id, s.domain, s.starts_at as "startsAt", s.minutes, s.place, s.room_for as "roomFor", to_char(s.starts_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day,
    case when s.starts_at > now() then 'next' when s.starts_at + make_interval(mins => s.minutes) > now() then 'now' else 'past' end as state,
    coalesce((select jsonb_agg(jsonb_build_object('id', case when a.person_id <> app.me() then a.id end, 'name', p.name) order by p.name)
      from applications a left join people p on p.id = a.person_id where a.slot_id = s.id), '[]') as people
  from slots s where s.drive_id = ${drive} and (${domain} = '' or s.domain = ${domain}) order by s.starts_at, s.domain, s.place`);

/** Which domain’s people to show: a lead has one, the president may narrow it down with ?domain=. */
export const domainFrom = (drive: Drive, asked: string) => (drive.domains.includes(asked) ? asked : "");

/** Changes whenever a decision, a domain or the list of people does. Releasing checks it, so nobody sends a list they haven’t read. */
export async function fingerprint(tx: Tx, drive: string) {
  const [row] = await tx<{ print: string }[]>`
    select md5(coalesce(string_agg(a.id::text || a.domain || coalesce(r.decision::text, 'undecided'), ',' order by a.id), '')) as print
    from applications a left join reviews r on r.application_id = a.id
    where a.drive_id = ${drive} and a.stage <> 'withdrawn' and a.person_id <> app.me()`;
  return row.print;
}
