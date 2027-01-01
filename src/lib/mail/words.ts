import "server-only";
import { domains, formatDay, formatTime, formatWhen, site } from "../content";
import { siteUrl } from "../env";
import { type IcsEvent, ics } from "../ics";
import type { MailKind, Mails, PassFacts } from "../mail-queue";
import type { Letter, Part } from "./render";

/** What each mail says. Facts come from the queue, and nothing here adds one of its own. */
export type Mail = Letter & { replyTo?: string; attach?: { name: string; body: string } };

/** The pages these mails open. */
const page = {
  pass: (code: string) => `${siteUrl()}/pass/${encodeURIComponent(code)}`,
  events: () => `${siteUrl()}/events`,
  inbox: () => `${siteUrl()}/dashboard/messages`,
  downloads: () => `${siteUrl()}/dashboard/downloads`,
  dashboard: () => `${siteUrl()}/dashboard`,
  drive: (slug: string) => `${siteUrl()}/join/${encodeURIComponent(slug)}`,
  certificate: (code: string) => `${siteUrl()}/certificates/${encodeURIComponent(code)}`,
};

/**
 * A stranger can type any name beside any address, so a mail must not carry a message of theirs to someone else.
 * Anything that looks like a link, or like more than a name, is left out.
 */
const clean = (typed: string, max = 80) => {
  const s = typed.replace(/\s+/g, " ").trim();
  return !s || s.length > max || /[@<>/\\:]|www|\.\p{L}{2,}|\d{4}/iu.test(s) ? "" : s;
};
export const firstName = (name: string) => {
  const words = clean(name).split(" ");
  // "A. Rao" and "K Priya" start with an initial, which is a cold thing to be called.
  const pick = words.find((w) => w.replace(/[^\p{L}\p{M}]/gu, "").length > 2) ?? words[0];
  if (pick.length > 24) return "";
  // College accounts are often written in capitals.
  return pick.length > 2 && pick === pick.toUpperCase() ? pick[0] + pick.slice(1).toLowerCase() : pick;
};
const hello = (name: string) => { const n = firstName(name); return n ? `Hi ${n},` : "Hi,"; };
const domainOf = (slug: string) => domains.find((d) => d.slug === slug)?.name ?? slug;
const isAddress = (s: string) => /^[^\s@,;:<>()"]+@[^\s@,;:<>()"]+\.[^\s@,;:<>()".]{2,}$/.test(s);

/** `precision` is set when a time is only roughly known. Then the mail says the day and no more. */
type Pass = PassFacts & { precision?: "start" | "day" | "month" | "year" | null };
export function whenOf(f: Pick<Pass, "startsAt" | "endsAt" | "precision">) {
  const [from, to] = [formatDay(f.startsAt), formatDay(f.endsAt)];
  if (f.precision === "month" || f.precision === "year") return formatWhen({ ...f, precision: f.precision });
  if (f.precision === "day") return from === to ? from : `${from} to ${to}`;
  if (f.precision === "start") return `${from}, ${formatTime(f.startsAt)}`;
  return from === to ? `${from}, ${formatTime(f.startsAt)} to ${formatTime(f.endsAt)}` : `${from}, ${formatTime(f.startsAt)} to ${to}, ${formatTime(f.endsAt)}`;
}
function ticket(f: Pass, crossed = false): Part {
  const name = clean(f.name);
  return { ticket: f.title, crossed, rows: [["When", whenOf(f)], ...(f.venue ? [["Where", f.venue] as [string, string]] : []), ...(name ? [["Name", name] as [string, string]] : [])] };
}
const calendar = (f: Pass) => {
  if (f.precision) return undefined;
  const event: IcsEvent = f;
  return { name: `${f.slug}.ics`, body: ics(event) };
};
const dayNumber = (when: string | number) => Math.floor((new Date(when).getTime() + 5.5 * 3600_000) / 86_400_000);
const howSoon = (startsAt: string, now: number) => ["Today", "Tomorrow"][dayNumber(startsAt) - dayNumber(now)] ?? formatDay(startsAt);

const booked = "You're getting this because this address was used to book a seat. If that wasn't you, reply to this mail and we'll take you off the list.";
const applied = "You're getting this because you applied to join us.";
const secret = "Keep the link to yourself. Whoever has it holds your seat.";

const words: { [K in MailKind]: (f: Mails[K], now: number) => Mail } = {
  rsvp_going: (f: Pass) => ({
    subject: `You're in: ${f.title}`, preview: `${whenOf(f)}. Your pass is inside.`, hello: hello(f.name), why: booked, attach: calendar(f),
    parts: [{ p: "Your seat is saved. Open your pass at the door and we'll scan it." }, ticket(f), { button: "Open your pass", href: page.pass(f.code) }, { p: "We've kept this seat for you, so please come." }, { p: secret }],
  }),
  rsvp_waitlist: (f: Pass) => ({
    subject: `You're on the waitlist: ${f.title}`, preview: "It's full right now. We'll mail you if a seat opens up.", hello: hello(f.name), why: booked,
    parts: [{ p: "Every seat is taken, so you're on the waitlist. When one opens up, it goes to whoever has waited longest, and we'll mail you if that's you." }, ticket(f), { button: "See where you stand", href: page.pass(f.code) }, { p: "Changed your mind? You can leave the waitlist from the same page. Once a seat is yours, it stays yours." }],
  }),
  rsvp_promoted: (f: Pass) => ({
    subject: `A seat opened up: ${f.title}`, preview: `It's yours. ${whenOf(f)}.`, hello: hello(f.name), why: booked, attach: calendar(f),
    parts: [{ p: "You were on the waitlist. A seat opened up, and it's yours." }, ticket(f), { button: "Open your pass", href: page.pass(f.code) }, { p: "We've kept it for you, so please come." }, { p: secret }],
  }),
  rsvp_reminder: (f: Pass, now) => ({
    subject: `${howSoon(f.startsAt, now)}: ${f.title}`, preview: `${whenOf(f)}${f.venue ? `, ${f.venue}` : ""}.`, hello: hello(f.name), why: booked, attach: calendar(f),
    parts: [{ p: "This one is close, and you have a seat." }, ticket(f), { button: "Open your pass", href: page.pass(f.code) }],
  }),
  event_cancelled: (f: Pass) => ({
    subject: `Cancelled: ${f.title}`, preview: "This event isn't happening. You don't have to do anything.", hello: hello(f.name), why: "You're getting this because this address was used to book a seat.",
    parts: [{ p: "We've had to cancel this one. Sorry. Your pass won't work any more, and you don't have to do anything." }, ticket(f, true), { p: "If it's in your calendar, delete it there. Questions? Reply to this mail." }, { button: "See other events", href: page.events() }],
  }),
  event_moved: (f: Pass) => {
    const waiting = f.status === "waitlist";
    return {
      subject: `New time or place: ${f.title}`, preview: `${whenOf(f)}${f.venue ? `, ${f.venue}` : ""}.`, hello: hello(f.name), why: booked, attach: waiting ? undefined : calendar(f),
      parts: [{ p: `We've changed when or where this happens. This is how it stands now, so forget what an earlier mail said. ${waiting ? "You're still on the waitlist." : "You still have your seat, and your pass still works."}` }, ticket(f), { button: waiting ? "See where you stand" : "Open your pass", href: page.pass(f.code) }, { p: waiting ? "You can leave the waitlist from the same page." : "Is the new time or place a problem? Reply to this mail." }],
    };
  },
  contact_team: (f) => {
    const name = clean(f.name), first = firstName(f.name), canReply = isAddress(f.email);
    return {
      subject: first ? `${first} wrote to us: ${f.topic}` : `New message: ${f.topic}`, preview: "From the contact form.", hello: "New message from the contact form.", replyTo: canReply ? f.email : undefined, why: "This goes to the chapter's address for every message from the contact form.",
      parts: [{ ticket: f.topic, rows: [["From", name || f.name], ["Email", f.email], ...(f.extra ? [[f.extraLabel || "Also", f.extra] as [string, string]] : [])] }, { quote: f.body }, { button: "Open the inbox", href: page.inbox() }, { p: canReply ? "Take it in the inbox first, so two people don't answer. Replying to this mail writes to the sender." : "Take it in the inbox first, so two people don't answer." }],
    };
  },
  contact_team_more: () => ({
    subject: "More messages are waiting in the inbox", preview: "Very many came in today.", hello: "Hi,", why: "This goes to the chapter's address when the contact form gets very many messages in a day.",
    parts: [{ p: "The contact form got so many messages today that we've stopped mailing you each one, to keep mail free for passes. They're all saved in the inbox." }, { button: "Open the inbox", href: page.inbox() }],
  }),
  daily_summary: (f, now) => {
    const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
    const fresh = f.booked.reduce((n, e) => n + e.fresh, 0), applied = f.applied.reduce((n, d) => n + d.fresh, 0);
    const lines = [
      ...f.soon.map((e) => `${e.title} is ${howSoon(e.startsAt, now).toLowerCase()}, and ${many(e.going, "person has", "people have")} a seat. Send them a reminder: their addresses are on the event's page.`),
      ...f.booked.map((e) => `${e.title}: ${many(e.fresh, "new RSVP")}. ${e.going} going${e.waiting ? `, ${e.waiting} on the waitlist` : ""}.`),
      ...f.applied.map((d) => `${d.drive}: ${many(d.fresh, "new application")}.`),
      ...(f.asked.waiting ? [`${many(f.asked.waiting, "person is", "people are")} waiting to hear if they can be a member${f.asked.fresh ? `, ${f.asked.fresh} of them new` : ""}.`] : []),
      ...(f.messages ? [`${many(f.messages, "message has", "messages have")} no answer yet.`] : []),
    ];
    const news = [f.soon.length && many(f.soon.length, "event") + " coming up", fresh && many(fresh, "new RSVP"), applied && many(applied, "new application"), f.asked.fresh && many(f.asked.fresh, "new member request")].filter(Boolean);
    return {
      subject: `Today on the site: ${news.join(", ")}`, preview: lines[0], hello: "Good morning,", why: "This goes to the chapter's address once a day, when something happened.",
      parts: [{ p: "This is what happened since yesterday, and what needs somebody." }, { list: lines }, { button: "Open the dashboard", href: page.dashboard() }, { p: `The site doesn't write to students itself. The lists to mail them from are at ${page.downloads()}.` }],
    };
  },
  contact_thanks: (f) => {
    const topic = clean(f.topic, 40);
    return {
      subject: "We got your message", preview: "It's in the chapter's inbox.", hello: hello(f.name), why: "You're getting this because this address was typed into our contact form. If that wasn't you, ignore it.",
      parts: [{ p: `Your message${topic ? ` (${topic})` : ""} is in the chapter's inbox. Someone on the team will read it.` }, { p: "Forgot something? Reply to this mail." }],
    };
  },
  welcome: (f) => ({
    subject: `Welcome to ${site.name}`, preview: "You're a member now.", hello: hello(f.name), why: `You're getting this because you're a member of ${site.name} now.`,
    parts: [{ p: `You're now a member of ${site.name}${f.domain ? `, in ${domainOf(f.domain)}` : ""}. Your name is on the members wall.` }, { p: "Your domain's tasks and meetings are in the dashboard." }, { button: "Open the dashboard", href: page.dashboard() }, { p: "Not sure where to start? Reply to this mail and ask." }],
  }),
  application_received: (f) => ({
    subject: `We have your application: ${f.drive}`, preview: `You applied for ${domainOf(f.domain)}.`, hello: hello(f.name), why: applied,
    parts: [{ p: `Your application for ${domainOf(f.domain)} is in.` }, { p: "You can change your answers until applications close." }, { button: "See your application", href: page.drive(f.slug) }, { p: "If there's an interview, we'll mail you to pick a time. Results go out to everyone together." }],
  }),
  interview_invite: (f) => ({
    subject: `Pick an interview time: ${f.drive}`, preview: `For ${domainOf(f.domain)}.`, hello: hello(f.name), why: applied,
    parts: [{ p: `We read your application for ${domainOf(f.domain)} and want to talk to you.` }, { p: "Pick a time that works for you." }, { button: "Pick a time", href: page.drive(f.slug) }, { p: "None of them work? Reply to this mail." }],
  }),
  application_yes: (f) => ({
    subject: `You're in: ${f.drive}`, preview: `Welcome to ${domainOf(f.domain)}.`, hello: hello(f.name), why: applied,
    parts: [{ p: `It's a yes. You're in, and your domain is ${domainOf(f.domain)}.` }, { p: "Your account is a member account now. Your domain's tasks and meetings are in the dashboard." }, { button: "Open the dashboard", href: page.dashboard() }],
  }),
  // The subject stays neutral. Nobody should read a no on a lock screen.
  application_no: (f) => ({
    subject: `Your result: ${f.drive}`, preview: "Results are out.", hello: hello(f.name), why: applied,
    parts: [{ p: `We read your application for ${domainOf(f.domain)}, and this time it's a no.` }, { p: "Thank you for the time you put into it. Come to our events anyway, and apply again when we next open applications." }, { button: "See what's on", href: page.events() }],
  }),
  certificate: (f) => ({
    subject: `Your certificate: ${f.title}`, preview: "It has its own link that anyone can check.", hello: hello(f.name), why: "You're getting this because we made a certificate with your name on it.",
    parts: [{ p: `Your certificate for ${f.title} is ready.` }, { button: "Open your certificate", href: page.certificate(f.code) }, { p: "The link shows that it's real, so you can put it in a CV or on LinkedIn." }, { p: "Is your name wrong? Reply to this mail and we'll sort it out." }],
  }),
};

/** Null when this version of the site has no such mail. */
export function write(kind: string, facts: unknown, now = Date.now()): Mail | null {
  if (!Object.hasOwn(words, kind)) return null;
  const mail = (words[kind as MailKind] as (f: unknown, now: number) => Mail)(facts, now);
  return { ...mail, subject: mail.subject.replace(/\s+/g, " ").trim().slice(0, 150) };
}
