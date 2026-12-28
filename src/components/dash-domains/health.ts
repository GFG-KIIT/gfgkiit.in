import type { Tx } from "@/lib/db";

/** What app.domain_health() counts. Numbers only: who applied, booked or is late stays with the people allowed to read it. */
export type Health = { domain: string; members: number; leads: number; waiting: number; waitingDays: number; openTasks: number; lateTasks: number; nextMeeting: Date | null; lastMeeting: Date | null; noMinutes: number; comingEvents: number; draftEvents: number };
/** Only the domains whoever asks looks after come back, whatever is asked for. */
export const healthOf = (tx: Tx, domains: string[]) => tx<Health[]>`
  select domain, members, leads, waiting, waiting_days as "waitingDays", open_tasks as "openTasks", late_tasks as "lateTasks", next_meeting as "nextMeeting", last_meeting as "lastMeeting",
    no_minutes as "noMinutes", coming_events as "comingEvents", draft_events as "draftEvents" from app.domain_health(${domains}::text[])`;

const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** A week without an answer is too long. */
const WAIT = 7;
/** What somebody should look at, worst first. An empty list means the domain is fine. `tasks` is where this person finds the domain's tasks: a lead has no list of every domain's. */
export function troubles(h: Health, tasks = `/dashboard/tasks?show=all&domain=${h.domain}`): { text: string; href: string; go: string }[] {
  const at = `domain=${h.domain}`;
  return [
    ...(h.leads ? [] : [{ text: "Nobody leads it", href: "/dashboard/people?show=team", go: "See the team" }]),
    ...(h.lateTasks ? [{ text: `${some(h.lateTasks, "task is", "tasks are")} late`, href: tasks, go: "See the tasks" }] : []),
    ...(h.waiting && h.waitingDays >= WAIT ? [{ text: `${some(h.waiting, "person has", "people have")} applied, and the first has waited ${h.waitingDays} days`, href: `/dashboard/people?${at}`, go: "See who applied" }] : []),
    ...(h.noMinutes ? [{ text: `${some(h.noMinutes, "meeting has", "meetings have")} no minutes`, href: `/dashboard/meetings?show=write&${at}`, go: "Write them" }] : []),
  ];
}
