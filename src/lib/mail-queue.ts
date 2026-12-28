import "server-only";
import type { Tx } from "./db";

/** Every mail the site can send. The database queues some of these itself (see app.queue_mail in supabase/migrations). Words live in src/lib/mail. */
export type PassFacts = { name: string; code: string; title: string; slug: string; startsAt: string; endsAt: string; venue: string | null; status: "going" | "waitlist" | "cancelled" };
type DriveFacts = { name: string; drive: string; slug: string; domain: string };
export type DaySummary = {
  booked: { title: string; fresh: number; going: number; waiting: number }[];
  /** Starts tomorrow or so, so the people coming could use a reminder. */
  soon: { id: string; title: string; startsAt: string; going: number }[];
  applied: { drive: string; slug: string; fresh: number }[];
  /** Asked to be a member: since yesterday, and in all. */
  asked: { fresh: number; waiting: number };
  messages: number;
};
export type Mails = {
  rsvp_going: PassFacts;
  rsvp_waitlist: PassFacts;
  rsvp_promoted: PassFacts;
  rsvp_reminder: PassFacts;
  event_cancelled: PassFacts;
  /** The start or the place changed after they booked. The database queues it. */
  event_moved: PassFacts;
  contact_team: { topic: string; name: string; email: string; extraLabel?: string; extra?: string; body: string };
  /** The last mail to the team on a day with very many messages. */
  contact_team_more: Record<string, never>;
  /** One a day to the chapter, when there is something to say. Counts only, nobody's name. */
  daily_summary: DaySummary;
  contact_thanks: { name: string; topic: string };
  welcome: { name: string; domain: string };
  application_received: DriveFacts;
  interview_invite: DriveFacts;
  application_yes: DriveFacts;
  application_no: DriveFacts;
  certificate: { name: string; title: string; code: string };
};
export type MailKind = keyof Mails;

/** Needs a system transaction. The same `key` is never queued twice. */
export async function queueMail<K extends MailKind>(tx: Tx, to: string, kind: K, facts: Mails[K], key?: string) {
  await tx`select app.queue_mail(${to}, ${kind}, ${tx.json(facts)}, ${key ?? null})`;
}
