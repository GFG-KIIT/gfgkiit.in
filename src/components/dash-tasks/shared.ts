import { showDay } from "@/components/dash/helpers";
import type { DomainSlug } from "@/content/types";
import { forChapter, tended } from "@/lib/access";
import { domains } from "@/lib/content";
import type { Me } from "@/lib/session";

/** Small pure helpers for the tasks, meetings and sponsors rooms. */

/** Ids come from addresses and forms, and the database throws on anything that isn't one. */
export const isId = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export const isDomain = (value: string): value is DomainSlug => domains.some((d) => d.slug === value);
/** No domain means the whole chapter. */
export const forWhom = (domain: string | null) => domains.find((d) => d.slug === domain)?.name ?? "Everyone";
export const domainOptions = domains.map((d) => ({ value: d.slug, label: d.name }));

/** "2027-01-09" from a date field, and a day that exists. */
export function isDay(value: string) {
  const at = /^20\d\d-\d\d-\d\d$/.test(value) ? new Date(value) : null;
  return at !== null && !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value);
}
/** The distance in words people use. `days` is counted by the database on an Indian calendar: minus two is two days late. */
export function dueWords(days: number, day: string) {
  if (days < 0) return days === -1 ? "Late by 1 day" : `Late by ${-days} days`;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return days < 7 ? new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "Asia/Kolkata" }).format(new Date(day)) : showDay(day);
}

/** For `ilike`: what someone typed, with its % and _ taken literally. */
export const contains = (typed: string) => `%${typed.replace(/[\\%_]/g, "\\$&")}%`;
/** Long text from a form. Browsers count a line break as one character and send two, which would trip the database's limits. */
export const longText = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
};

/** The domains whose tasks and meetings this person runs, for a form or a filter. */
export const domainsFor = (me: Me) => { const mine = tended(me, domains.map((d) => d.slug)); return domainOptions.filter((d) => mine.includes(d.value)); };
/** Runs any tasks and meetings at all: a domain's, or the whole chapter's. */
export const runsWork = (me: Me) => forChapter(me) || domainsFor(me).length > 0;
/** Which domain a form is about. Whoever runs only one never picks, and what their form says about it is ignored. "" is the whole chapter, and that belongs to the core team. */
export function readDomain(me: Me, typed: string): { domain: string; error?: string } {
  const mine = domainsFor(me), chapter = forChapter(me);
  if (!mine.length && chapter) return { domain: "" };
  if (mine.length === 1 && !chapter) return { domain: mine[0].value };
  if (!typed && chapter) return { domain: "" };
  return { domain: typed, error: mine.some((d) => d.value === typed) ? undefined : "Pick one of the domains you look after." };
}
