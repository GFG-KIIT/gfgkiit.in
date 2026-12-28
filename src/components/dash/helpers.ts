/** Plain functions for pages and server actions. No React here, so import it from anywhere. */

/** What `await searchParams` gives you, for one name. */
type Param = string | string[] | undefined;
/** One search param as trimmed text. "" when it is missing. */
export const oneParam = (value: Param) => (Array.isArray(value) ? (value[0] ?? "") : (value ?? "")).trim().slice(0, 200);
/** The page number from ?page=, never below 1. */
export const pageParam = (value: Param) => Math.max(1, Math.trunc(Number(oneParam(value))) || 1);

/** India has no daylight saving, so the offset never changes. */
const IST = 5.5 * 36e5;
/** An instant as a datetime-local value on an Indian clock: "2027-01-09T17:30". "" when there is no valid time. */
export function toLocalInput(when: string | Date | null | undefined) {
  const at = when ? new Date(when).getTime() : NaN;
  return Number.isNaN(at) ? "" : new Date(at + IST).toISOString().slice(0, 16);
}
/** A datetime-local value read on an Indian clock: "2027-01-09T17:30" becomes "2027-01-09T17:30:00+05:30". */
export const fromLocalInput = (value: string) => (/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) ? `${value}:00+05:30` : value);

const words = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
const parts = (when: string | Date) => Object.fromEntries(words.formatToParts(new Date(when)).map((p) => [p.type, p.value]));
/** "Sat 9 Jan 2027" */
export function showDay(when: string | Date) {
  const p = parts(when);
  return `${p.weekday} ${p.day}\u00a0${p.month} ${p.year}`;
}
/** "5:30 pm" */
export function showTime(when: string | Date) {
  const p = parts(when);
  return `${p.hour}:${p.minute}\u00a0${p.dayPeriod.toLowerCase()}`;
}
/** "Sat 9 Jan 2027, 5:30 pm" */
export const showWhen = (when: string | Date) => `${showDay(when)}, ${showTime(when)}`;

/** Money is stored in paise, and big numbers arrive from the database as text. 1250000 becomes "₹12,500". */
export const showMoney = (paise: number | string) => {
  const rupees = Number(paise) / 100;
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: rupees % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(rupees);
};

/** What DashLines submits, as a list. Blank lines are dropped. */
export const toLines = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
/** One form value as trimmed text. "" when it is missing or a file. */
export const text = (data: FormData, name: string) => {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
};
