import { domains } from "@/lib/content";

/** One question of a drive, as stored in drives.questions. The database checks `max` and `required` again. */
export type Question = { id: string; label: string; hint: string; max: number; required: boolean };

/** Safe for a domain that has since been renamed or removed. */
export const nameOfDomain = (slug: string) => domains.find((d) => d.slug === slug)?.name ?? slug;

const said: Record<string, string> = {
  sign_in_needed: "You’ve been signed out. Sign in again, then send it.",
  applications_closed: "Applications are closed right now, so this wasn’t sent.",
  already_member: "You’re a member already. Reload the page to see it.",
  drive_closed: "Applications are closed, so this wasn’t saved.",
  bad_domain: "This drive isn’t taking people for that domain. Pick another.",
  answer_missing: "One of the questions still needs an answer.",
  answer_too_long: "One of the answers is too long.",
  already_in_interviews: "You’ve been invited to an interview, so your answers are fixed now. You can still withdraw.",
  // Never says why: a full time would mean someone else was invited.
  slot_full: "That time isn’t free any more. Pick another.",
  slot_gone: "That time isn’t free any more. Pick another.",
  slot_started: "Your interview has already started, so the time can’t change now.",
  already_released: "The results are out, so this drive can’t change any more.",
  close_it_first: "Close applications first, then release the results.",
  some_undecided: "Someone still has no decision. If everyone here has one, it’s your own application. The lead of that domain, or another president or vice president, has to decide that one.",
  not_allowed: "That isn’t yours to change, or it has already changed. Reload the page to see where it stands.",
};
/** What everyone who asks to be a member is asked. The database holds the same limits, in member_requests. */
export const memberQuestions: Question[] = [
  { id: "why", label: "Why do you want to be a member?", hint: "A few honest lines beat a long essay.", max: 1000, required: true },
  { id: "made", label: "Something you’ve made, or want to make", hint: "A link is fine. So is an idea.", max: 600, required: false },
];

/** What a person reads when a database rule says no. `word` comes from reason(). */
export const inWords = (word: string, otherwise: string) => said[word] ?? otherwise;

export const isId = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
