import { createHash, timingSafeEqual } from "node:crypto";
import { asSystem } from "@/lib/db";
import { site } from "@/lib/content";
import { wired } from "@/lib/env";
import { type DaySummary, queueMail } from "@/lib/mail-queue";
import { canSend } from "@/lib/mail/send";
import { runMail } from "@/lib/mail/queue";
import { syncSheet } from "@/lib/sheets";
import { backup } from "./backup";

/** Seconds. The parts below share 50 of them. */
export const maxDuration = 60;

const hash = (text: string) => createHash("sha256").update(text).digest();
/** Hashes have one length, so comparing them gives away neither the secret nor how long it is. */
const allowed = (request: Request) => Boolean(process.env.CRON_SECRET) && timingSafeEqual(hash(request.headers.get("authorization") ?? ""), hash(`Bearer ${process.env.CRON_SECRET}`));

// asSystem in this file: a clock runs it, not a person. It answers with counts only.

const tidy = () => asSystem(async (tx) => {
  const [{ done }] = await tx<{ done: { rsvps_cleared: number } }[]>`select app.nightly() as done`;
  // app.nightly() clears sent mail. Mail that never went out holds an address too.
  const unsent = await tx`delete from mail_queue where sent_at is null and created_at < now() - interval '30 days'`;
  return { rsvpsCleared: done.rsvps_cleared, oldMailCleared: unsent.count };
});

/**
 * Runs once a day but not to the minute, so the window starts at 22 hours and not 24: a late run can't step over an event.
 * The key holds the start time, so nobody is told twice, and a moved event is told again. An event known only by its month has no day to be near.
 */
const remind = (): Promise<number | "off"> => !wired.mailsPeople() ? Promise.resolve("off" as const) : asSystem(async (tx) => {
  await tx`
    select app.queue_mail(r.email, 'rsvp_reminder', app.pass_facts(e, r), 'reminder:' || r.id || ':' || r.code || ':' || extract(epoch from e.starts_at)::bigint)
    from events e join rsvps r on r.event_id = e.id
    where e.state = 'published' and e.precision is distinct from 'month' and e.starts_at between now() + interval '22 hours' and now() + interval '48 hours' and r.status = 'going' and r.email is not null`;
  // Only the new ones: a mail made in this transaction carries this transaction's time.
  const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from mail_queue where kind = 'rsvp_reminder' and created_at = now()`;
  return n;
});

/** One mail to the chapter about the last day, so nobody has to look at the dashboard to know. Quiet days get none. */
const summary = () => !canSend() ? Promise.resolve("off" as const) : asSystem(async (tx) => {
  const booked = await tx<DaySummary["booked"]>`
    select e.title, count(*) filter (where r.created_at > now() - interval '1 day' and r.status <> 'cancelled')::int as fresh, count(*) filter (where r.status = 'going')::int as going, count(*) filter (where r.status = 'waitlist')::int as waiting
    from events e join rsvps r on r.event_id = e.id where e.state = 'published' and e.ends_at > now()
    group by e.id having count(*) filter (where r.created_at > now() - interval '1 day' and r.status <> 'cancelled') > 0 order by e.starts_at`;
  // From today's first hour after this job to the end of tomorrow, on an Indian clock.
  const soon = await tx<DaySummary["soon"]>`
    select e.id::text, e.title, to_char(e.starts_at at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS"+05:30"') as "startsAt", (select count(*)::int from rsvps r where r.event_id = e.id and r.status = 'going') as going
    from events e where e.state = 'published' and e.precision is distinct from 'month' and (e.starts_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date + 1 order by e.starts_at`;
  const applied = await tx<DaySummary["applied"]>`
    select d.title as drive, d.slug, count(*)::int as fresh from applications a join drives d on d.id = a.drive_id where a.created_at > now() - interval '1 day' and a.stage <> 'withdrawn' group by d.id order by d.title`;
  const [asked] = await tx<DaySummary["asked"][]>`
    select count(*)::int as waiting, count(*) filter (where r.asked_at > now() - interval '1 day')::int as fresh from people p left join member_requests r on r.person_id = p.id where p.status = 'waiting'`;
  const [{ messages }] = await tx<{ messages: number }[]>`select count(*)::int as messages from messages where state = 'new'`;
  if (!booked.length && !soon.length && !applied.length && !asked.fresh) return "quiet" as const;
  const [{ day }] = await tx<{ day: string }[]>`select (now() at time zone 'Asia/Kolkata')::date::text as day`;
  await queueMail(tx, site.email, "daily_summary", { booked: [...booked], soon: [...soon], applied: [...applied], asked, messages }, `summary:${day}`);
  return "queued" as const;
});

/** Events coming up or just over, and those whose RSVPs were cleared this week or by someone who asked, so the names leave the sheet as well. */
const sheets = async () => {
  if (!wired.sheets()) return "off" as const;
  const events = await asSystem((tx) => tx<{ id: string }[]>`
    select id from events where sheet_id is not null and state <> 'draft'
      and (ends_at > now() - interval '2 days' or ends_at between now() - interval '6 months 7 days' and now() - interval '6 months'
        or ends_at > now() - interval '6 months' and exists (select from rsvps r where r.event_id = events.id and r.email is null)) order by starts_at limit 40`);
  const queue = events.map((e) => e.id);
  const work = async () => { for (let id = queue.shift(); id; id = queue.shift()) await syncSheet(id, 40_000); };
  await Promise.all([work(), work(), work()]);
  // syncSheet() keeps its troubles to itself and the log, so this says tried and not done.
  return { tried: events.length };
};

const mail = async (budget: number) => {
  const run = await runMail(budget);
  const [left] = await asSystem((tx) => tx<{ waiting: number; gaveUp: number }[]>`
    select count(*) filter (where tries < 5)::int as waiting, count(*) filter (where tries >= 5)::int as "gaveUp" from mail_queue where sent_at is null`);
  return { ...run, ...left };
};

/** One part that breaks or hangs doesn't take the others with it. */
async function part<T>(name: string, seconds: number, work: () => Promise<T>): Promise<T | "failed" | "too_slow"> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<"too_slow">((done) => { timer = setTimeout(() => done("too_slow"), seconds * 1000); });
  try { return await Promise.race([work(), late]); } catch (e) {
    const { code, message } = (e ?? {}) as { code?: string; message?: string };
    // Our own short words, or the database's code. Its full message can hold a name or an address.
    console.error(`Nightly, ${name}:`, code ?? (/^[a-z_\d]+$/.test(message ?? "") ? message : "unknown"));
    return "failed";
  } finally { clearTimeout(timer); }
}

export async function GET(request: Request) {
  if (!allowed(request)) return Response.json({ error: "Not allowed" }, { status: 401 });
  if (!wired.database()) return Response.json({ database: "off" }, { status: 503 });
  const start = Date.now();
  const tidied = await part("tidy", 10, tidy);
  const reminded = await part("reminders", 8, remind);
  const summed = await part("summary", 6, summary);
  const left = () => 50 - (Date.now() - start) / 1000;
  const [mailed, copied, saved] = await Promise.all([
    part("mail", left(), () => mail((left() - 14) * 1000)),
    part("sheets", left(), sheets),
    part("backup", left(), backup),
  ]);
  const result = { tidy: tidied, reminders: reminded, summary: summed, mail: mailed, sheets: copied, backup: saved, seconds: Math.round((Date.now() - start) / 1000) };
  // A red mark in the hosting logs when something broke, even though the rest was done.
  const broken = [tidied, reminded, summed, mailed, copied, saved].some((r) => r === "failed" || r === "too_slow");
  return Response.json(result, { status: broken ? 500 : 200, headers: { "cache-control": "no-store" } });
}
