import { showTime, showWhen } from "@/components/dash/helpers";

/** "Today, 5:30 pm". `days` is counted by the database on an Indian calendar. */
export const whenWords = (days: number, at: Date) => (days === 0 ? `Today, ${showTime(at)}` : days === 1 ? `Tomorrow, ${showTime(at)}` : days === -1 ? `Yesterday, ${showTime(at)}` : showWhen(at));

export type Mode = "offline" | "online" | "hybrid";
export const modes: { value: Mode; label: string; hint: string }[] = [
  { value: "offline", label: "In person", hint: "Everyone in one room" },
  { value: "online", label: "Online", hint: "Everyone on a call" },
  { value: "hybrid", label: "Both", hint: "A room, and a call for the rest" },
];
export const isMode = (value: string): value is Mode => modes.some((m) => m.value === value);
export const modeLabel = (mode: Mode) => (mode === "hybrid" ? "In person and online" : modes.find((m) => m.value === mode)!.label);

const lengths = [[30, "30 minutes"], [45, "45 minutes"], [60, "1 hour"], [90, "1 and a half hours"], [120, "2 hours"], [180, "3 hours"], [240, "4 hours"]] as const;
export const lengthOptions = lengths.map(([value, label]) => ({ value: String(value), label }));
export const lengthWords = (long: number) => lengths.find(([value]) => value === long)?.[1] ?? `${long} minutes`;

/** A stored link, ready to show. Only plain https addresses count. */
export function callLink(link: string | null) {
  if (!link || !/^https:\/\/\S+$/i.test(link) || !URL.canParse(link)) return null;
  const url = new URL(link);
  return url.username || url.password ? null : { href: url.href, host: url.hostname.replace(/^www\./, "") };
}
/** What someone typed for the room and the call. Only what belongs to the way they meet is kept: a hidden field can still hold old words. */
export function readWhere(mode: Mode, room: string, typed: string): { place: string; link: string; errors: { place?: string; link?: string } } {
  const errors: { place?: string; link?: string } = {};
  const place = mode === "online" ? "" : room;
  // "meet.google.com/abc" is what people copy.
  const link = mode === "offline" ? "" : /^[\w-]+(\.[\w-]+)+\/\S*$/.test(typed) ? `https://${typed}` : typed;
  if (/^https?:\/\//i.test(place)) errors.place = mode === "offline" ? "That's a link. Pick Online or Both, and it goes in its own box." : "That's a link. It goes in the box for the call.";
  else if (place.length > 120) errors.place = "Keep the place under 120 characters.";
  if (link && !callLink(link)) errors.link = "That isn't a link we can open. It should start with https://.";
  else if (link.length > 500) errors.link = "That's over 500 characters. Use the short version of the link.";
  return { place, link, errors };
}

/** Separate lines, without the dashes and numbers people put in front of them. */
export const noteLines = (notes: string) => [...new Set(notes.split("\n").map((line) => line.replace(/^\s*(?:[-*•–]|\d{1,2}[.)]|\[[ x]?\])\s+/i, "").trim()).filter(Boolean))];

/** The three parts of the minutes. */
export type Minutes = { discussed: string | null; decided: string | null; next: string | null };
export const minuteParts: { name: keyof Minutes; title: string; max: number }[] = [
  { name: "discussed", title: "What was talked about", max: 10000 },
  { name: "decided", title: "What was decided", max: 5000 },
  { name: "next", title: "What happens next", max: 5000 },
];
export const minutesText = (m: Minutes) => minuteParts.map((p) => (m[p.name] ? `${p.title}\n${m[p.name]}` : "")).filter(Boolean).join("\n\n");
