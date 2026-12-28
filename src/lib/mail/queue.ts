import "server-only";
import { asSystem, type Tx } from "../db";
import { wired } from "../env";
import { type Outcome, canSend, send, teamAddress } from "./send";
import { type Mail, write } from "./words";

/**
 * How a mail leaves, and why it never leaves twice.
 *
 * Nobody can both send a mail and write "sent" in our database in one step, so one of the two comes first and a crash can fall in between.
 * We write first: a mail is marked as sent, that is saved, and only then does it go out. A crash in between loses that one mail
 * and never repeats it. That is the better mistake here, because everything a mail says is also on the site: the pass, the inbox, the result.
 * If Brevo clearly refuses, the mark comes off again and it waits for another try.
 *
 *   sent_at set, last_error null         sent
 *   sent_at set, "sending"               going out now, or a crash caught it. Not repeated
 *   sent_at set, "no_answer", "brevo_504" may have arrived. Not repeated
 *   sent_at set, "not_needed"            out of date before its turn came, so it was dropped
 *   sent_at null                         waiting. After 5 tries it stays here and isn't tried again
 */
const TRIES = 5;
/** Brevo's "slow down". Everything stops, but only for a moment. */
const TOO_FAST = "brevo_429";
/** Minutes to wait after the first, second, third and fourth refusal. The first is short enough for the same run to try again, because after it nothing runs until the next visitor. */
const waits = [0.25, 15, 60, 360];
/** What people travel for, then passes, then mail the team must act on, then what has a date, then thanks. */
/** Mail for the chapter itself. The rest is for students, and leaves only when that is switched on. */
const ours = ["contact_team", "contact_team_more", "daily_summary"];
const order = ["event_cancelled", "event_moved", "rsvp_going", "rsvp_promoted", "rsvp_waitlist", "contact_team", "contact_team_more", "daily_summary", "interview_invite", "rsvp_reminder", "application_yes", "application_no", "certificate", "welcome", "application_received", "contact_thanks"];

const dailyLimit = () => { const n = Number(process.env.MAIL_DAILY_LIMIT || 300); return Number.isInteger(n) && n >= 0 ? n : 300; };
const news = ["event_cancelled", "event_moved"], passes = ["rsvp_going", "rsvp_promoted", "rsvp_waitlist"];
/**
 * How many mails may have gone today before this kind has to wait. Of 300: reminders, certificates and the rest stop at 200, passes at 255,
 * and only a cancelled or moved event may use the last 45. So a full hall's reminders can't hold up a pass, and nothing holds up a cancellation.
 */
const ceiling = (kind: string) => Math.ceil(dailyLimit() * (news.includes(kind) ? 1 : passes.includes(kind) ? 0.85 : 2 / 3));
/** 22 hours and not 24: the nightly job can start up to an hour earlier than yesterday, and would find yesterday's mail still counted. If that is ever too many, Brevo says no and the mail waits. */
const usedToday = (tx: Tx) => tx`(select count(*) from mail_queue where sent_at > now() - interval '22 hours' and last_error is distinct from 'not_needed')`;

/** What is left of today's mail for this kind once everything already waiting ahead of it has gone. Below zero is how many have to wait for tomorrow. */
export const mailRoom = (kind: "event_cancelled" | "event_moved") => asSystem(async (tx) => {
  const ahead = news.includes(kind) ? news : [...news, ...passes];
  const [{ taken }] = await tx<{ taken: number }[]>`select (${usedToday(tx)} + (select count(*) from mail_queue where sent_at is null and tries < ${TRIES} and kind = any(${ahead})))::int as taken`;
  return ceiling(kind) - taken;
});

type Row = { id: string; to_email: string; kind: string; payload: Record<string, unknown>; tries: number };
type Claimed = { row: Row; /** What is true now, for a mail about a booking. Null when there is no reason to send it any more. */ facts: Record<string, unknown> | null };

/** asSystem: the queue belongs to nobody, and people can't read it. */
const claim = () => asSystem(async (tx): Promise<Claimed | null> => {
  // One claim at a time, or two runs could both count 299 and send two more.
  await tx`select pg_advisory_xact_lock(7012027)`;
  const [row] = await tx<Row[]>`
    update mail_queue set sent_at = clock_timestamp(), tries = tries + 1, last_error = 'sending' where id = (
      select id from mail_queue where sent_at is null and send_after <= now() and tries < ${TRIES}
        and ${usedToday(tx)} < case when kind = any(${news}) then ${ceiling(news[0])}::int when kind = any(${passes}) then ${ceiling(passes[0])}::int else ${ceiling("")}::int end
      order by array_position(${order}::text[], kind) nulls last, send_after, id limit 1 for update skip locked)
    returning id::text, to_email, kind, payload, tries`;
  if (!row) return null;
  if (row.kind === "event_cancelled") {
    const [event] = await tx<{ precision: string | null }[]>`select precision from events where slug = ${String(row.payload.slug)} and ends_at > now()`;
    return { row, facts: event ? { ...row.payload, ...event } : null };
  }
  // They may have left the team while it waited, in a handover for one.
  if (row.kind === "welcome") {
    const [member] = await tx<{ id: string }[]>`select id from people where 'welcome:' || id = (select dedupe_key from mail_queue where id = ${row.id}) and status = 'approved'`;
    return { row, facts: member ? row.payload : null };
  }
  if (!row.kind.startsWith("rsvp_") && row.kind !== "event_moved") return { row, facts: row.payload };
  // It may have waited a day. Read the booking again, so nobody hears about a place they gave up, or an old time or room.
  const [now] = await tx<{ facts: Record<string, unknown> }[]>`
    select app.pass_facts(e, r) || jsonb_build_object('precision', e.precision) as facts from rsvps r join events e on e.id = r.event_id
    where r.code = ${String(row.payload.code)} and lower(r.email) = lower(${row.to_email}) and e.state = 'published'
      and case ${row.kind} when 'event_moved' then r.status <> 'cancelled' and e.ends_at > now() when 'rsvp_waitlist' then r.status = 'waitlist' and e.ends_at > now()
        when 'rsvp_reminder' then r.status = 'going' and e.starts_at > now() else r.status = 'going' and e.ends_at > now() end`;
  return { row, facts: now?.facts ?? null };
});

const settle = (id: string, tries: number, { result, code }: Outcome) => asSystem(async (tx) => {
  if (result === "sent" || result === "unsure") await tx`update mail_queue set last_error = ${code} where id = ${id}`;
  // A refusal of everything doesn't use up this mail's tries.
  else if (result === "stop") await tx`update mail_queue set sent_at = null, last_error = ${code}, tries = tries - 1, send_after = now() + make_interval(secs => ${code === TOO_FAST ? 10 : 300}) where id = ${id}`;
  else await tx`update mail_queue set sent_at = null, last_error = ${code}, send_after = now() + make_interval(secs => ${60 * waits[Math.min(tries, waits.length) - 1]}) where id = ${id}`;
});

/** Milliseconds until the next refused mail may try again. Mail held back by the daily limit doesn't count, or this would never end. */
const nextTry = () => asSystem(async (tx) => {
  const [{ ms }] = await tx<{ ms: number | null }[]>`select (extract(epoch from min(send_after) - now()) * 1000)::float8 as ms from mail_queue where sent_at is null and tries < ${TRIES} and send_after > now()`;
  return ms;
});
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

export type MailCounts = { sent: number; unsure: number; refused: number; dropped: number };
/** Sends what it can in `budget` milliseconds, and tries again whatever was refused if there is time. A mail that has started is always finished. */
export async function runMail(budget = 50_000): Promise<MailCounts> {
  const counts: MailCounts = { sent: 0, unsure: 0, refused: 0, dropped: 0 };
  // The database queues mail for students by itself. Nobody is going to send it, so their addresses don't lie around here, and switching it on later doesn't let old mail loose.
  if (!wired.mailsPeople()) await asSystem((tx) => tx`delete from mail_queue where sent_at is null and kind <> all(${ours})`);
  if (!canSend()) return counts;
  const end = Date.now() + budget;
  let open = true, tooFast = false;
  const work = async () => {
    while (open && Date.now() < end) {
      const next = await claim();
      if (!next) return;
      const { row, facts } = next;
      if (!facts) {
        await asSystem((tx) => tx`update mail_queue set last_error = 'not_needed' where id = ${row.id}`);
        counts.dropped++;
        continue;
      }
      let mail: Mail | null = null, outcome: Outcome;
      try { mail = write(row.kind, facts); } catch {}
      if (!mail) outcome = { result: "retry", code: "cannot_write" };
      else outcome = await send(row.id, ours.includes(row.kind) ? teamAddress() : row.to_email, mail).catch((): Outcome => ({ result: "unsure", code: "no_answer" }));
      await settle(row.id, row.tries, outcome);
      if (outcome.result === "stop") { open = false; tooFast = outcome.code === TOO_FAST; }
      if (outcome.result === "sent") counts.sent++;
      else if (outcome.result === "unsure") counts.unsure++;
      else counts.refused++;
    }
  };
  // A few at a time: 300 one after another wouldn't fit in a minute, and a crash can only lose the ones on their way.
  for (;;) {
    const done = await Promise.allSettled([work(), work(), work(), work()]);
    const broken = done.find((d) => d.status === "rejected");
    if (broken) throw broken.reason;
    if (!open && !tooFast) return counts;
    const wait = tooFast ? 10_000 : await nextTry();
    if (wait === null || Date.now() + wait >= end) return counts;
    await pause(wait + 100);
    open = true; tooFast = false;
  }
}
