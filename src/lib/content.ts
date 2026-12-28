/**
 * The only door to site content, in two halves:
 *   here              types, wording that lives in code, and formatters. Safe in client components
 *   ./content-db.ts   everything the team edits: events, albums, people, alumni, companies, goals. Server only
 * Components never import from src/content.
 */
import { domains } from "@/content/domains";
import { site } from "@/content/site";
import { history } from "@/content/story";
import type { ChapterEvent } from "@/content/types";

export type * from "@/content/types";
export type * from "@/content/about";
export { bits, firstMonth, paces, questions } from "@/content/about";
export { domains, history, site };

const zone = "Asia/Kolkata";
const day = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: zone });
const long = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: zone });
const month = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: zone });
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: zone });

export const formatDay = (iso: string) => day.format(new Date(iso));
export const formatLongDate = (iso: string) => long.format(new Date(iso));
/** "6 pm", or "5:30 pm" when the minutes matter. */
export const formatTime = (iso: string) => time.format(new Date(iso)).replace(":00", "").toLowerCase();
export const formatEventDate = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)}`;

/** As much of the date as we know: "January 2024", "12 to 14 March 2021", "30 October to 2 November 2026" or "8 September 2024". */
export function formatWhen(e: Pick<ChapterEvent, "startsAt" | "endsAt" | "precision">) {
  const start = new Date(e.startsAt), end = new Date(e.endsAt);
  if (e.precision === "month") return month.format(start);
  const [from, to] = [long.format(start), long.format(end)];
  // With only the start known, the end is a guess.
  if (from === to || e.precision === "start") return from;
  const [date, name, year] = from.split(" ");
  return `${to.endsWith(` ${name} ${year}`) ? date : to.endsWith(year) ? `${date} ${name}` : from} to ${to}`;
}

/** For one line of text: the date and time, or only as much of the date as we know. */
export const formatNext = (e: Pick<ChapterEvent, "startsAt" | "endsAt" | "precision">) => (e.precision === "day" || e.precision === "month" ? formatWhen(e) : formatEventDate(e.startsAt));

export const domainName = (slug?: string) => domains.find((d) => d.slug === slug)?.name;
/** First and last: "Simran Kaur Bedi" is SB, "Asha" is A. */
export function initials(name: string) {
  const words = name.trim().split(/\s+/);
  return [words[0], ...(words.length > 1 ? [words[words.length - 1]] : [])].map((w) => [...w][0] ?? "").join("").toUpperCase();
}
const small = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
/** For the start of a sentence: "Six people", "One person", "14 people". */
export const countOf = (n: number, one: string, many: string) => `${small[n] ?? n} ${n === 1 ? one : many}`;
