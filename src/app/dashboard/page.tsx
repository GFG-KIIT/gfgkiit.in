import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Empty, PageHead, showDay, showTime } from "@/components/dash";
import styles from "@/components/dash-events/events.module.css";
import { healthOf, troubles } from "@/components/dash-domains/health";
import { domainsFor, forWhom } from "@/components/dash-tasks/shared";
import { ADMIN, isTop, mayEnter, roleOf } from "@/lib/access";
import { asMe, requireAccess, type Me } from "@/lib/session";

export const metadata = { title: "Overview" };

/** One sentence that leads to the place where it gets sorted out. */
type Line = { key: string; title: string; note?: string; go: string; href: string };
/** `days` counts from today in India. Below zero is late. */
type Task = { id: string; title: string; days: number; total: number };
type Event = { id: string; slug: string; title: string; startsAt: Date; precision: string | null; days: number; venue: string | null; seats: number | null; left: number | null; runs: boolean; going: number; waiting: number; inside: number };
type Draft = { id: string; title: string; startsAt: Date; precision: string | null; days: number };
type Meeting = { id: string; title: string; startsAt: Date; days: number; place: string | null; online: boolean };

export default async function OverviewPage() {
  const me = await requireAccess("member", "/dashboard");
  const top = isTop(me.access), hosts = mayEnter(me, "events");
  // An admin hears about every domain they look after. A lead sees the same about their own under Domains.
  const cares = me.domain === ADMIN && !top ? domainsFor(me).map((d) => d.value as string).filter((d) => d !== ADMIN) : [];
  const { waiting, messages, tasks, events, drafts, meetings, owed, health, news } = await asMe(async (tx) => {
    const today = tx`(now() at time zone 'Asia/Kolkata')::date`;
    const daysTo = (column: string) => tx`(${tx(column)} at time zone 'Asia/Kolkata')::date - ${today}`;
    const next = tx`
      select e.id, e.slug, e.title, e.starts_at as "startsAt", e.precision, ${daysTo("starts_at")} as days, e.venue, e.seats, app.seats_left(e.id) as left, app.runs_event(e.id) as runs, n.going, n.waiting, n.inside
      from events e cross join lateral (
        select count(*) filter (where status = 'going')::int as going, count(*) filter (where status = 'waitlist')::int as waiting, count(checked_in_at)::int as inside from rsvps r where r.event_id = e.id
      ) n where e.state = 'published' and e.ends_at > now()`;
    return {
      waiting: mayEnter(me, "people") ? (await tx<{ n: number }[]>`select count(*)::int as n from people where status = 'waiting' ${top ? tx`` : tx`and domain = ${me.domain}`}`)[0].n : 0,
      messages: mayEnter(me, "messages") ? (await tx<{ n: number }[]>`select count(*)::int as n from messages where state = 'new'`)[0].n : 0,
      tasks: await tx<Task[]>`select id, title, due_on - ${today} as days, count(*) over ()::int as total from tasks where owner_id = ${me.personId} and state <> 'done' and due_on <= ${today} + 7 order by due_on, id limit 3`,
      // Everything on today that they run, then the next one: theirs if there is one, otherwise the chapter's.
      events: await tx<Event[]>`(${next} and app.runs_event(e.id) and (e.starts_at at time zone 'Asia/Kolkata')::date <= ${today} order by e.starts_at limit 3)
        union all (${next} and not (app.runs_event(e.id) and (e.starts_at at time zone 'Asia/Kolkata')::date <= ${today}) order by app.runs_event(e.id) desc, e.starts_at limit 1)`,
      drafts: hosts ? await tx<Draft[]>`select id, title, starts_at as "startsAt", precision, ${daysTo("starts_at")} as days from events where state = 'draft' and starts_at between now() and now() + interval '14 days' and app.runs_event(id) order by starts_at limit 3` : [],
      meetings: await tx<Meeting[]>`select id, title, starts_at as "startsAt", ${daysTo("starts_at")} as days, place, mode = 'online' as online from meetings where starts_at > now() - interval '30 minutes' order by starts_at limit 1`,
      // The president can write any minutes, so they aren't told about each one.
      owed: top ? [] : await tx<{ id: string; title: string; total: number }[]>`
        select m.id, m.title, count(*) over ()::int as total from meetings m left join minutes n on n.meeting_id = m.id
        where m.starts_at + make_interval(mins => m.long) < now() and m.starts_at > now() - interval '60 days' and n.published_at is null and app.writes_minutes(m.id) order by m.starts_at desc limit 1`,
      health: cares.length ? await healthOf(tx, cares) : [],
      // For whoever couldn't come: this week's minutes, unless they were ticked as there.
      news: await tx<{ id: string; title: string; at: Date }[]>`
        select m.id, m.title, m.starts_at as at from minutes n join meetings m on m.id = n.meeting_id
        where n.published_at > now() - interval '7 days' and (m.domain is null or m.domain = ${me.domain}) and not exists (select from meeting_people w where w.meeting_id = m.id and w.person_id = ${me.personId}) order by n.published_at desc limit 2`,
    };
  });

  const doors = events.filter((e) => e.runs && e.days <= 0), next = events.find((e) => !doors.includes(e)), meeting = meetings[0];
  const more = (tasks[0]?.total ?? 0) - tasks.length;
  const ill = health.filter((h) => troubles(h).length);
  const now: Line[] = [
    ...doors.map((e) => ({ key: e.id, title: `${e.title} is on ${e.precision === "month" ? "this month" : e.days < 0 ? "now" : "today"}`, note: [[e.days < 0 && e.precision !== "month" && `Since ${showDay(e.startsAt)}`, timed(e) && showTime(e.startsAt), e.venue].filter(Boolean).join(", "), `${e.inside} of ${e.going} checked in`].filter(Boolean).join(". "), go: "Scan passes", href: `/dashboard/scan?event=${e.id}` })),
    ...(waiting ? [{ key: "people", title: `${waiting} ${waiting === 1 ? "person wants" : "people want"} to be a member`, note: top ? "Nothing opens for them until somebody says yes." : `They applied to ${forWhom(me.domain)}. Nothing opens for them until you say yes.`, go: "Read and decide", href: "/dashboard/people" }] : []),
    ...(messages ? [{ key: "messages", title: `${messages} new ${messages === 1 ? "message" : "messages"}`, note: "Nobody has picked them up yet.", go: "Read them", href: "/dashboard/messages" }] : []),
    ...(ill.length > 3
      ? [{ key: "domains", title: `${ill.length} domains could use a look`, note: `${ill.slice(0, 3).map((h) => forWhom(h.domain)).join(", ")} and ${ill.length - 3} more.`, go: "See them", href: "/dashboard/domains" }]
      : ill.map((h) => ({ key: h.domain, title: `${forWhom(h.domain)} could use a look`, note: `${troubles(h).map((t) => t.text).join(". ")}.`, go: "Open the domain", href: `/dashboard/domains/${h.domain}` }))),
    ...(owed.length ? [{ key: "minutes", title: owed[0].total > 1 ? `${owed[0].total} meetings have no minutes` : `${owed[0].title} has no minutes`, note: "People who couldn't come are waiting to read what happened.", go: "Write them", href: owed[0].total > 1 ? "/dashboard/meetings?show=write" : `/dashboard/meetings/${owed[0].id}` }] : []),
    ...tasks.map((t) => ({ key: t.id, title: t.title, note: due(t.days), go: "Open the task", href: `/dashboard/tasks/${t.id}` })),
    ...(more > 0 ? [{ key: "tasks", title: `${more} more ${more === 1 ? "task" : "tasks"} due this week`, go: "See your tasks", href: "/dashboard/tasks" }] : []),
    ...drafts.map((e) => ({ key: e.id, title: `${e.title} isn't published yet`, note: `It's meant to happen ${lower(when(e))}.`, go: "Finish the draft", href: `/dashboard/events/${e.id}` })),
  ];
  const soon: Line[] = [
    ...(next ? [{ key: next.id, title: next.title, note: `${when(next)}${next.venue ? `, ${next.venue}` : ""}. ${seats(next)}`, go: next.runs ? "See who's coming" : "See the event", href: next.runs ? `/dashboard/events/${next.id}` : `/events/${next.slug}` }] : []),
    ...(meeting ? [{ key: meeting.id, title: meeting.title, note: `Meeting. ${when(meeting)}${meeting.place ? `, ${meeting.place}` : meeting.online ? ", online" : ""}`, go: "See the agenda", href: `/dashboard/meetings/${meeting.id}` }] : []),
  ];
  const missed: Line[] = news.map((m) => ({ key: m.id, title: m.title, note: `Meeting on ${showDay(m.at)}. You weren't ticked as there.`, go: "Read the minutes", href: `/dashboard/meetings/${m.id}` }));

  return (
    <>
      <PageHead title="What needs you" line={job(me)} />
      {now.length > 0 ? <Lines items={now} label="What needs you" /> : (
        <div className={styles.lines}><Empty title="Nothing right now">{hears(me)}</Empty></div>
      )}
      {soon.length > 0 && (
        <section>
          <h2 className={styles.linesHead}>Coming up</h2>
          <Lines items={soon} label="Coming up" />
        </section>
      )}
      {missed.length > 0 && (
        <section>
          <h2 className={styles.linesHead}>What you missed</h2>
          <Lines items={missed} label="What you missed" />
        </section>
      )}
    </>
  );
}

/** What an empty page is waiting for: only what this person can get. */
function hears(me: Me) {
  const news = [mayEnter(me, "people") && "people", mayEnter(me, "messages") && "messages"].filter((n) => n !== false);
  return news.length ? `New ${new Intl.ListFormat("en-IN").format([...news, "tasks"])} show up here when they need you.` : "Tasks show up here when they're due.";
}
/** What this dashboard is for. Every role has its own. */
function job(me: Me) {
  const mine = domainsFor(me).map((d) => d.label), names = new Intl.ListFormat("en-IN").format(mine);
  switch (roleOf(me)) {
    case "president": return "You decide who is in and who does what, and look after sponsors and money.";
    case "vice_president": return "You can do what the president does, except the handover and changing the president.";
    case "core": return "You run the chapter's events, its messages and what the site says.";
    case "admin_lead": return "You look after every domain, and say which admin has which.";
    case "admin": return mine.length ? `You look after ${names}: the tasks, the meetings and their minutes.` : "You don't have a domain to look after yet. The Administration lead gives you one.";
    case "lead": return mine.length ? `You run ${names}.` : "You don't have a domain yet. Ask the president to set it.";
    default: return me.domain ? `Your tasks, and what's on in ${forWhom(me.domain)}.` : "Your tasks and meetings.";
  }
}

const Lines = ({ items, label }: { items: Line[]; label: string }) => (
  <ul className={styles.lines} aria-label={label}>
    {items.map((l) => (
      <li key={l.key}>
        <Link href={l.href}>
          <span><strong>{l.title}</strong>{l.note && <span>{l.note}</span>}</span>
          <b><span>{l.go}</span><ChevronRight size={20} aria-hidden="true" /></b>
        </Link>
      </li>
    ))}
  </ul>
);

const due = (days: number) => (days < -1 ? `${-days} days late` : days === -1 ? "Due yesterday" : days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due in ${days} days`);
type When = { startsAt: Date; days: number; precision?: string | null };
const timed = (e: When) => e.precision !== "day" && e.precision !== "month";
function when(e: When) {
  if (e.precision === "month") return showDay(e.startsAt).split(/\s/).slice(2).join(" ");
  return `${e.days < 0 ? "On now" : e.days === 0 ? "Today" : e.days === 1 ? "Tomorrow" : showDay(e.startsAt)}${timed(e) ? `, ${showTime(e.startsAt)}` : ""}`;
}
const lower = (text: string) => (/^To/.test(text) ? text[0].toLowerCase() + text.slice(1) : /^\d|^[A-Z][a-z]+ \d{4}$/.test(text) ? `in ${text}` : `on ${text}`);
function seats(e: Event) {
  const left = e.seats === null ? "" : e.left ? `${e.left} of ${e.seats} seats left` : "Full";
  if (!e.runs) return left && `${left}.`;
  return `${[`${e.going} going`, e.waiting && `${e.waiting} waiting`, left && left.toLowerCase()].filter(Boolean).join(", ")}.`;
}
