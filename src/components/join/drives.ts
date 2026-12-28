import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { asPublic } from "@/lib/db";
import { wired } from "@/lib/env";
import { asMe } from "@/lib/session";
import { tags } from "@/lib/tags";
import type { Question } from "./words";

/** "soon" and "over" come from the dates: a drive nobody has closed by hand still stops at its closing time. */
export type Phase = "soon" | "open" | "over" | "released";
export type PublicDrive = { slug: string; title: string; intro: string; opensAt: string; closesAt: string; domains: string[]; questions: Question[]; phase: Phase; /** Closed by hand before its day, so that day says nothing. */ early: boolean };

/** Everything a stranger may see, newest first. Null when it can’t be read right now. */
export async function getDrives(): Promise<PublicDrive[] | null> {
  "use cache";
  cacheTag(tags.drives);
  cacheLife("minutes");
  if (!wired.database()) return [];
  try {
    const rows = await asPublic((tx) => tx<(Omit<PublicDrive, "opensAt" | "closesAt"> & { opensAt: Date; closesAt: Date })[]>`
      select slug, title, intro, opens_at as "opensAt", closes_at as "closesAt", domains, questions,
        case when state = 'released' then 'released' when state = 'closed' or now() >= closes_at then 'over' when now() < opens_at then 'soon' else 'open' end as phase, state = 'closed' and closes_at > now() as early
      from drives where state <> 'draft' order by closes_at desc, slug limit 40`);
    return rows.map((d) => ({ ...d, opensAt: d.opensAt.toISOString(), closesAt: d.closesAt.toISOString() }));
  } catch {
    return null;
  }
}

export type Slot = { id: string; startsAt: Date; minutes: number; place: string };
export type Mine = {
  id: string;
  domain: string;
  answers: Record<string, string>;
  stage: "applied" | "interview" | "withdrawn";
  /** "waiting" until results are released, whatever has been decided. The database makes sure. */
  result: "waiting" | "yes" | "no";
  slot: (Slot & { started: boolean }) | null;
  /** Times that still have room. Only for someone who was invited. */
  free: Slot[];
};

/** This person’s own application, and whether the drive is taking answers this second. */
export async function getMine(slug: string) {
  return asMe(async (tx) => {
    const [drive] = await tx<{ id: string; open: boolean; released: boolean; questions: Question[] }[]>`
      select id, state = 'open' and now() >= opens_at and now() < closes_at as open, state = 'released' as released, questions
      from drives where slug = ${slug} and state <> 'draft'`;
    if (!drive) return null;
    const [row] = await tx<(Omit<Mine, "slot" | "free"> & { slotId: string | null })[]>`
      select id, domain, answers, stage, slot_id as "slotId", app.my_result(id) as result
      from applications where drive_id = ${drive.id} and person_id = app.me()`;
    if (!row) return { ...drive, mine: null };
    const { slotId, ...mine } = row;
    const slots = row.stage === "interview" && !drive.released
      ? await tx<(Slot & { started: boolean; room: number })[]>`
          select id, starts_at as "startsAt", minutes, place, starts_at <= now() as started, app.slot_room(id) as room
          from slots where drive_id = ${drive.id} and domain = ${row.domain} and (starts_at > now() or id = ${slotId}) order by starts_at, place`
      : [];
    return {
      ...drive,
      mine: {
        ...mine,
        slot: slots.find((s) => s.id === slotId) ?? null,
        free: slots.filter((s) => s.id !== slotId && !s.started && s.room > 0).map(({ id, startsAt, minutes, place }) => ({ id, startsAt, minutes, place })),
      } satisfies Mine,
    };
  });
}

/** Whether any KIIT student can ask to be a member, or only the people a president picked. False when it can’t be read. */
export async function getOpen(): Promise<boolean> {
  "use cache";
  cacheTag(tags.drives);
  cacheLife("minutes");
  if (!wired.database()) return false;
  try {
    const [row] = await asPublic((tx) => tx<{ open: boolean }[]>`select open_to_everyone as open from membership`);
    return row.open;
  } catch {
    return false;
  }
}

/** Where this person stands: may they ask right now, did a president pick them, and what did they send. */
export const getMyRequest = () => asMe(async (tx) => {
  const [row] = await tx<{ may: boolean; picked: boolean; domain: string | null; why: string | null; made: string | null }[]>`
    select app.may_apply() as may, p.may_apply as picked, p.domain, r.why, r.made from people p left join member_requests r on r.person_id = p.id where p.id = app.me()`;
  return row;
});

/** The drives this person applied to, for the list page. */
export const getMyDrives = () => asMe((tx) => tx<{ slug: string; title: string; domain: string; stage: Mine["stage"]; released: boolean }[]>`
  select d.slug, d.title, a.domain, a.stage, d.state = 'released' as released
  from applications a join drives d on d.id = a.drive_id where a.person_id = app.me() order by a.created_at desc`);
