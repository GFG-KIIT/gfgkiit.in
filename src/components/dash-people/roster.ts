import { domainOptions, NO_NUMBERS } from "./words";

/** Reads a pasted team list, one person a line: name, email, domain, year, title. Pure: it never looks in the database. */
export type NewPerson = { name: string; email: string; domain: string; year: number | null; title: string };
export type RosterLine = NewPerson & { line: number; raw: string; problems: string[]; note?: string; /** Already on the team, so there's nothing to do. */ here?: boolean };
export const MAX_LINES = 300;

const plain = (s: string) => s.toLowerCase().replace(/&/g, "").replace(/\band\b/g, "").replace(/[^a-z0-9]/g, "");
const known = domainOptions.map((d) => ({ slug: d.value, slugKey: plain(d.value), nameKey: plain(d.label) }));
const nicknames: Record<string, string> = { cp: "competitive-programming", ml: "ai-ml" };
/** Accepts "AI/ML", "ai-ml", "Cloud" or "web development", but only when it can mean one domain. */
export function readDomain(text: string): string | null {
  const key = plain(text);
  if (key.length < 2) return null;
  const only = (test: (d: (typeof known)[number]) => boolean) => { const hits = known.filter(test); return hits.length === 1 ? hits[0].slug : null; };
  return nicknames[key]
    ?? only((d) => d.slugKey === key || d.nameKey === key)
    ?? only((d) => d.nameKey.startsWith(key) || key.startsWith(d.slugKey))
    ?? (key.length > 2 ? only((d) => d.nameKey.includes(key)) : null);
}
const readYear = (text: string) => { const found = /^([1-4])\s*(st|nd|rd|th)?(\s*year)?$/i.exec(text); return found ? Number(found[1]) : null; };

/** The checks a single form and a pasted line share. Keys are field names. */
export function checkPerson(raw: Record<keyof NewPerson, string>): { person: NewPerson; errors: Partial<Record<keyof NewPerson, string>> } {
  const errors: Partial<Record<keyof NewPerson, string>> = {};
  const person: NewPerson = { name: raw.name.replace(/\s+/g, " ").trim(), email: raw.email.trim().toLowerCase(), domain: readDomain(raw.domain) ?? "", year: readYear(raw.year.trim()), title: raw.title.trim() || "Member" };
  if (!person.name) errors.name = "Their name is missing.";
  else if (person.name.length > 80) errors.name = "That name is too long. Keep it under 80 characters.";
  else if (person.name.includes("@")) errors.name = "That's an email where the name should be.";
  else if (/\d/.test(person.name)) errors.name = NO_NUMBERS;
  if (!person.email) errors.email = "Their KIIT email is missing.";
  else if (!/^[^\s@]+@([a-z0-9-]+\.)?kiit\.ac\.in$/.test(person.email) || person.email.length > 160) errors.email = `"${person.email.slice(0, 60)}" isn't a KIIT address. It should end in kiit.ac.in.`;
  if (!person.domain) errors.domain = raw.domain.trim() ? `No single domain is called "${raw.domain.trim().slice(0, 40)}".` : "Their domain is missing.";
  if (raw.year.trim() && !person.year) errors.year = `"${raw.year.trim().slice(0, 20)}" isn't a year. Use 1 to 4, or leave it empty.`;
  if (person.title.length > 60) errors.title = "That title is too long. Keep it under 60 characters.";
  return { person, errors };
}

/** Tabs come from a spreadsheet, commas from a file. A comma inside "quotes" is part of the value. */
function cells(line: string) {
  if (line.includes("\t")) return line.split("\t").map((c) => c.trim().replace(/^"(.*)"$/, "$1"));
  return [...line.matchAll(/\s*(?:"((?:[^"]|"")*)"|([^,]*))\s*(?:,|$)/g)].map((m) => (m[1] !== undefined ? m[1].replace(/""/g, '"') : (m[2] ?? "")).trim());
}
export function readRoster(text: string): { lines: RosterLine[]; heading: boolean; over: number } {
  const all = text.split(/\r?\n/).map((raw, i) => ({ raw, line: i + 1 })).filter((l) => l.raw.trim());
  const heading = Boolean(all[0] && cells(all[0].raw).some((c) => /^(e-?mail|kiit e?-?mail|email (id|address))$/i.test(c)));
  const people = heading ? all.slice(1) : all;
  const seen = new Map<string, number>();
  const lines = people.slice(0, MAX_LINES).map(({ raw, line }): RosterLine => {
    const [name = "", email = "", domain = "", year = "", title = "", ...extra] = cells(raw);
    const { person, errors } = checkPerson({ name, email, domain, year, title });
    const problems = Object.values(errors);
    if (extra.some(Boolean)) problems.push("There are more than five things on this line. Check for a stray comma.");
    const before = seen.get(person.email);
    if (person.email && before) problems.push(`Same email as line ${before}.`);
    else if (person.email) seen.set(person.email, line);
    return { ...person, line, raw, problems };
  });
  return { lines, heading, over: Math.max(0, people.length - MAX_LINES) };
}
