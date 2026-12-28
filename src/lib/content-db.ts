import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { extraAlbums, photos } from "@/content/albums";
import { alumni, companies } from "@/content/alumni";
import { domains } from "@/content/domains";
import { events } from "@/content/events";
import { members } from "@/content/members";
import { SAMPLE_PEOPLE } from "@/content/site";
import { goals, product } from "@/content/story";
import type { Album, AlumniMilestone, ChapterEvent, Company, DomainSlug, EventStop, Goal, Person, Photo, Product, Rank } from "@/content/types";
import { formatWhen } from "./content";
import { asPublic } from "./db";
import { wired } from "./env";
import { tags } from "./tags";

/**
 * The other half of content.ts: what the team edits, read as a stranger would read it. Without a database it comes from src/content.
 * A database that is set but can't be reached throws. The last good page stays up, which beats quietly showing samples as if they were us.
 */

/** Until this is on, search engines stay out and the footer says the site isn't finished. */
export const siteIsLive = () => process.env.SITE_LIVE === "1";

/** An empty column is simply not there, the way src/content leaves things out. */
type Row<T> = { [K in keyof T]: T[K] | null };
const full = <T extends object>(row: Row<T>) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length))) as T;
const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

// Events ------------------------------------------------------------------------------------------------------------
type EventRow = Omit<ChapterEvent, "link"> & { linkLabel?: string; linkHref?: string };

export async function getEvents(): Promise<ChapterEvent[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.events);
  if (!wired.database()) return events;
  // Times leave the database already in Indian time, because pages cut the date out of the text.
  const rows = await asPublic((tx) => {
    const at = (column: string) => tx`to_char(${tx(column)} at time zone 'Asia/Kolkata', 'YYYY-MM-DD"T"HH24:MI:SS"+05:30"')`;
    return tx<Row<EventRow>[]>`
      select slug, title, kind, domain, ${at("starts_at")} as "startsAt", ${at("ends_at")} as "endsAt", precision, venue, summary, details, bring, schedule, seats,
        link_label as "linkLabel", link_href as "linkHref", nullif(state = 'cancelled', false) as cancelled, ${at("rsvp_closes_at")} as "rsvpClosesAt"
      from events where state <> 'draft' order by starts_at desc, slug`;
  });
  return rows.map((row) => {
    const { linkLabel, linkHref, schedule, domain, ...event } = full<EventRow>(row);
    const stops = list(schedule).filter((s) => isText(s.title) && isText(s.at) && !Number.isNaN(Date.parse(s.at))).map((s): EventStop => ({ at: String(s.at), title: String(s.title), note: isText(s.note) ? s.note : "" }));
    return {
      ...event,
      ...(isDomain(domain) && { domain }),
      ...(stops.length && { schedule: stops }),
      ...(linkLabel && linkHref && { link: { label: linkLabel, href: linkHref } }),
    };
  });
}
const isDomain = (slug: unknown): slug is DomainSlug => domains.some((d) => d.slug === slug);

export const getEvent = async (slug: string) => (await getEvents()).find((e) => e.slug === slug);

/** `now` is a parameter so pages decide how to cache it. Call Date.now() inside a "use cache" function with cacheLife("hours"). Cancelled ones are in here too, marked. */
export const getUpcomingEvents = async (now: number) => (await getEvents()).filter((e) => Date.parse(e.endsAt) > now).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
/**
 * For cacheLife: "hours", but over as soon as the next event is. Otherwise the first visitor after a quiet night would still be told it's coming up.
 * Never under five minutes, because Next doesn't prepare a page that lives shorter than that.
 */
export function untilNextIsOver(upcoming: ChapterEvent[], now: number) {
  const left = Math.min(...upcoming.map((e) => Math.ceil((Date.parse(e.endsAt) - now) / 1000)));
  const expire = Math.min(Math.max(left, 301), 86400);
  return { stale: 300, revalidate: Math.min(3600, expire - 1), expire };
}
/** Only what really happened. */
export const getPastEvents = async (now: number) => (await getEvents()).filter((e) => !e.cancelled && Date.parse(e.endsAt) <= now).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));

// Albums ------------------------------------------------------------------------------------------------------------
type Shelved = Omit<Album, "link"> & { /** The event it belongs to. */ event?: string; /** Belongs to an event strangers can't see yet, so neither can they see this. */ secret?: boolean };

async function readAlbums(): Promise<Shelved[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.albums, tags.events);
  if (!wired.database()) return [...Object.entries(photos).map(([slug, shots]) => ({ slug, event: slug, title: "", text: [], photos: shots })), ...extraAlbums];
  const [albums, shots] = await asPublic(async (tx) => [
    await tx<{ id: string; slug: string; event: string | null; secret: boolean; title: string; date: string | null; place: string | null; text: string[] }[]>`
      select a.id, a.slug, e.slug as event, a.event_id is not null and e.id is null as secret, a.title, a.date_label as date, a.place, a.text
      from albums a left join events e on e.id = a.event_id where a.published order by a.sort, a.created_at desc, a.slug`,
    await tx<(Omit<Photo, "caption"> & { album: string; caption: string | null })[]>`
      select album_id as album, src, width, height, alt, caption from photos where not hidden order by sort, created_at, id`,
  ] as const);
  return albums.map((a) => ({
    slug: a.slug, title: a.title, text: a.text, secret: a.secret,
    event: a.event ?? undefined, date: a.date ?? undefined, place: a.place ?? undefined,
    photos: shots.filter((p) => p.album === a.id).map((p) => ({ src: p.src, width: p.width, height: p.height, alt: p.alt || p.caption || `A photo from ${a.title}`, caption: p.caption ?? undefined })),
  }));
}

/** Every finished event as an album, newest first, then the ones that belong to no event. An album can still be waiting for its photos. */
export async function getAlbums(now: number): Promise<Album[]> {
  const [past, shelf] = [await getPastEvents(now), await readAlbums()];
  return [
    ...past.map((e): Album => {
      const own = shelf.find((a) => a.event === e.slug);
      return { slug: e.slug, title: e.title, date: own?.date ?? formatWhen(e), place: own?.place ?? e.venue, text: own?.text.length ? own.text : [e.summary, ...(e.details ?? [])], link: e.link, photos: own?.photos ?? [] };
    }),
    ...shelf.filter((a) => !a.event && !a.secret).map(({ slug, title, date, place, text, photos }): Album => ({ slug, title, date, place, text, photos })),
  ];
}

// People ------------------------------------------------------------------------------------------------------------
/** Goes by the title, for the samples and for a database that keeps levels from strangers. "Web lead" and the like run a domain; everyone else with a title is core team. */
const rankOf = (role: string): Rank => (/ lead$/i.test(role) ? "lead" : /^member$/i.test(role.trim()) ? "member" : "core");
const order: Rank[] = ["core", "lead", "member"];
type PersonRow = { name: string; role: string; domain: string | null; year: Person["year"] | null; avatar: string | null; linkedin: string | null; github: string | null; instagram: string | null; level: string | null };

async function readPeople(): Promise<Person[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.people);
  if (!wired.database()) return [];
  const rows = await asPublic(async (tx) => {
    const [{ open }] = await tx<{ open: boolean }[]>`select has_column_privilege('public.people', 'access', 'select') as open`;
    // The accounts for trying things out on a local copy are all called "Test something". They're nobody, and neither is the chapter's shared mailbox.
    return tx<PersonRow[]>`
      select name, role_title as role, domain, year, avatar, linkedin, github, instagram, ${open ? tx`access::text` : tx`null::text`} as level
      from people where status = 'approved' and name not like 'Test %' and role_title <> 'Chapter account' order by sort, array_position(${domains.map((d) => d.slug as string)}::text[], domain), name, id`;
  });
  return rows
    .map(({ level, name, role, domain, year, avatar, linkedin, github, instagram }) => ({
      // Visitors never get the level, so then the title says who is first.
      first: level === "president" || (level === null && /^president\b/i.test(role)) ? 2 : level === "vice_president" || (level === null && /^vice[- ]president\b/i.test(role)) ? 1 : 0,
      person: {
        name, role, ...(isDomain(domain) && { domain }), year: year ?? undefined, avatar: avatar ?? undefined,
        social: { linkedin: linkedin ?? undefined, github: github ?? undefined, instagram: instagram ?? undefined },
        rank: level === null ? rankOf(role) : level === "president" || level === "vice_president" || level === "core" ? "core" : level === "lead" ? "lead" : "member",
      } satisfies Person,
    }))
    .sort((a, b) => order.indexOf(a.person.rank) - order.indexOf(b.person.rank) || b.first - a.first)
    .map(({ person }) => person);
}

/** Everyone on the wall, core team first. One real person is enough to send every sample home. */
export async function getPeople() {
  const real = await readPeople();
  const everyone = real.length ? real : members.map((m): Person => ({ ...m, rank: rankOf(m.role) }));
  return { members: everyone, coreTeam: everyone.filter((p) => p.rank === "core"), domainLeads: everyone.filter((p) => p.rank === "lead"), sample: !real.length && SAMPLE_PEOPLE };
}

export async function getAlumni(): Promise<{ list: AlumniMilestone[]; sample: boolean }> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.alumni);
  const rows = wired.database()
    ? await asPublic((tx) => tx<Row<AlumniMilestone>[]>`select name, avatar, batch, then_role as "then", now_role as "now", achievement from alumni where published and name not like 'Test %' order by sort, batch desc, name`)
    : [];
  return rows.length ? { list: rows.map((r) => full<AlumniMilestone>(r)), sample: false } : { list: alumni, sample: SAMPLE_PEOPLE };
}

// Small things ------------------------------------------------------------------------------------------------------
export async function getCompanies(): Promise<Company[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.companies);
  if (!wired.database()) return companies;
  return [...(await asPublic((tx) => tx<Company[]>`select name, logo, scale from companies order by sort, name`))].map((c) => ({ ...c }));
}

/** Blocks are loose JSON, so anything of the wrong shape is dropped here and never reaches a page. */
async function readBlock(key: string): Promise<Record<string, unknown>[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.blocks);
  if (!wired.database()) return [];
  const [row] = await asPublic((tx) => tx<{ value: unknown }[]>`select value from site_blocks where key = ${key}`);
  return list(row?.value);
}
export async function getGoals(): Promise<Goal[]> {
  const ours = (await readBlock("goals")).filter((g) => isText(g.title) && isText(g.line) && isText(g.proof)).map((g) => ({ title: String(g.title), line: String(g.line), proof: String(g.proof) }));
  return ours.length ? ours : goals;
}
export async function getProduct(): Promise<Product> {
  const numbers = (await readBlock("product_numbers")).filter((n) => isText(n.value) && isText(n.label)).map((n) => ({ value: String(n.value), label: String(n.label) }));
  return numbers.length ? { ...product, numbers } : product;
}
