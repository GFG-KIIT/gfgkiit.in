/** Small rules about accounts. Plain functions, safe to import from client and server. */

import { type Access, isTop } from "./access";

/** Remembered while someone is away at Google: where they were going. */
export const NEXT_COOKIE = "gfg-next";
/** Supabase leaves its session cookies open to scripts, for sites that use it in the browser. Ours never does. */
export const sessionCookie = { httpOnly: true, secure: process.env.NODE_ENV === "production" };

const HERE = "http://here.invalid";
/** Starts with one slash and holds nothing a browser would quietly turn into another, however many times it was encoded. */
function isPath(value: string) {
  let plain = value;
  try {
    for (let i = 0; i < 4 && plain !== decodeURIComponent(plain); i++) plain = decodeURIComponent(plain);
  } catch {} // A lone "%" is allowed. What came before it has been looked at.
  return !/\s/.test(value) && [value, plain].every((v) => /^\/(?![/\\])[^\\\p{Cc}]*$/u.test(v));
}
/** A path on this site, or null. Anything that could send someone to another site is refused. */
export function safeNext(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300 || !isPath(value)) return null;
  const url = URL.parse(value, HERE);
  if (url?.origin !== HERE) return null;
  // Checked again, because "/.//evil.com" only turns into "//evil.com" here.
  const path = url.pathname + url.search + url.hash;
  return isPath(path) && !/^\/(auth|sign-in|welcome)(?![\w-])/.test(path) ? path : null;
}

/** Browsers say where a request came from, and a page can't fake it. Keeps other sites from posting to ours. Origin alone isn't enough: privacy settings can turn it into "null". */
export function sameOrigin(headers: Headers) {
  if (headers.get("sec-fetch-site") === "same-origin") return true;
  const from = URL.parse(headers.get("origin") ?? "");
  return Boolean(from) && from!.host === (headers.get("x-forwarded-host") ?? headers.get("host"));
}

/** KIIT's Google names often carry the roll number, and arrive in capitals. The number must never get as far as a name. */
export function tidyName(value: unknown) {
  if (typeof value !== "string") return "";
  const name = value.replace(/_/g, " ").replace(/\S*\d\S*/g, " ").replace(/\s+/g, " ").replace(/^[^\p{L}]+|[^\p{L}\p{M}.]+$/gu, "").slice(0, 80).trim();
  return /\p{Ll}/u.test(name) ? name : name.toLowerCase().replace(/(^|[\s.'’-])(\p{Ll})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase());
}
/** The word people call them by. Skips an initial or "Md" in front. */
export function firstName(name: string) {
  const words = name.trim().split(/\s+/);
  return words.find((w) => !/^(.\.?|md\.?|mohd\.?)$/iu.test(w)) ?? words[0];
}

export const yearOptions = [
  { value: "1", label: "1st year" },
  { value: "2", label: "2nd year" },
  { value: "3", label: "3rd year" },
  { value: "4", label: "4th year" },
  { value: "other", label: "Postgrad, or something else" },
];
export const yearName = (year: number | null) => yearOptions.find((o) => o.value === String(year))?.label;

/** Pages of the site itself. The first word of a post's or an organisation's address looks like a username, and is nobody's. */
const notPeople: Record<string, string[]> = {
  github: ["orgs", "topics", "search", "settings", "features", "marketplace", "explore", "trending", "collections", "notifications", "login", "join", "sponsors", "apps"],
  instagram: ["p", "reel", "reels", "stories", "explore", "tv", "accounts", "direct", "share", "s"],
};
const sites = {
  linkedin: { host: /^([a-z]+\.)?linkedin\.com$/, path: /^\/in\/([^/]+)/, handle: /^[\p{L}\p{N}_-]{3,100}$/u, make: (h: string) => `https://www.linkedin.com/in/${encodeURIComponent(h)}` },
  github: { host: /^(www\.)?github\.com$/, path: /^\/([^/]+)/, handle: /^[a-z\d](?:-?[a-z\d]){0,38}$/i, make: (h: string) => `https://github.com/${h}` },
  instagram: { host: /^(www\.|m\.)?instagram\.com$/, path: /^\/([^/]+)/, handle: /^[\w.]{1,30}$/, make: (h: string) => `https://www.instagram.com/${h}` },
};
export type LinkSite = keyof typeof sites;
/** Takes a username or an address and gives back a clean address. "" when empty, null when it isn't one. */
export function tidyLink(site: LinkSite, value: string): string | null {
  const text = value.trim();
  if (!text) return "";
  const { host, path, handle, make } = sites[site];
  let name = text.replace(/^@/, "").replace(/^in\/|\/$/g, "");
  if ((/[./]/.test(name) && !handle.test(name)) || /\.com(\/|$)/i.test(name)) {
    const url = URL.parse(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    const found = url && host.test(url.hostname) ? path.exec(url.pathname)?.[1] : null;
    if (!found) return null;
    try { name = decodeURIComponent(found); } catch { return null; }
  }
  return handle.test(name) && !notPeople[site]?.includes(name.toLowerCase()) ? make(name) : null;
}

export type Profile = { name: string; domain: string | null; year: number | null; linkedin: string | null; github: string | null; instagram: string | null };
/** Members have a place on the wall, so their form also asks for a photo, a domain and links. Alumni have left it. */
export const onWall = (me: { status: string }) => me.status === "approved";
/** A member now or before. */
export const wasIn = (me: { status: string }) => onWall(me) || me.status === "alumni";
/** What was approved stays what was approved. The database holds to this too, in app.guard_people(). */
export const isFixed = (me: { status: string; access: Access }) => wasIn(me) && !isTop(me.access);
/** What the profile form starts with. A year is "" until someone has answered, because "something else" is an answer too. */
export const startValues = ({ name, domain, year, linkedin, github, instagram }: Profile, answered: boolean) => ({ name, domain, year: year ?? (answered ? "other" : ""), linkedin, github, instagram });
/** Reads the profile form. The database checks again, and also decides who may change what. */
export function readProfile(data: FormData, domains: readonly string[]) {
  const read = (name: string) => { const v = data.get(name); return typeof v === "string" ? v.trim().slice(0, 300) : ""; };
  const values = Object.fromEntries(["name", "domain", "year", "linkedin", "github", "instagram"].map((n) => [n, read(n)]));
  const errors: Record<string, string> = {};
  const name = values.name.replace(/\s+/g, " ");
  if (!name) errors.name = "Your name is missing.";
  else if (/\d/.test(name)) errors.name = "Just your name. Leave the roll number out, because names are public.";
  else if (name.length > 80) errors.name = "That’s longer than 80 letters. Use the short version.";
  else if (!/^\p{L}[\p{L}\p{M}\s.'’\u200c\u200d-]*$/u.test(name)) errors.name = "Use letters only.";
  if (values.domain && !domains.includes(values.domain)) errors.domain = "Pick a domain from the list.";
  if (!yearOptions.some((o) => o.value === values.year)) errors.year = "Pick your year.";
  const link = (site: LinkSite, problem: string) => {
    const tidy = tidyLink(site, values[site]);
    if (tidy === null) errors[site] = problem;
    return tidy || null;
  };
  const profile: Profile = {
    name,
    domain: values.domain || null,
    year: Number(values.year) || null,
    linkedin: link("linkedin", "That isn’t a LinkedIn profile. It looks like linkedin.com/in/your-name."),
    github: link("github", "That isn’t a GitHub username or profile address."),
    instagram: link("instagram", "That isn’t an Instagram username or profile address."),
  };
  return { profile, errors, values };
}
