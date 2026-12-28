/** Turns the log into sentences. It only knows which columns changed, never what they said, so neither do we. The one exception is where a person went: `changed` then also holds "status:declined", and "state:open" for a drive. */
export type Entry = { table: string; action: "insert" | "update" | "delete"; changed: string[]; /** Up to three names, when the log kept them. */ labels: string[]; /** How many things changed the same way in the same minute. */ count: number; /** Someone changing their own details. */ self: boolean; /** The person is unknown: the site itself, or a deleted account. */ nobody: boolean; keys: string[] };

const things: Record<string, [one: string, many: string]> = {
  people: ["a person", "people"], events: ["an event", "events"], albums: ["an album", "albums"], photos: ["a photo", "photos"], messages: ["a message", "messages"],
  alumni: ["an alumni medal", "alumni medals"], companies: ["a company", "companies"], drives: ["a recruitment drive", "recruitment drives"], certificates: ["a certificate", "certificates"],
  sponsors: ["a sponsor", "sponsors"], tasks: ["a task", "tasks"], meetings: ["a meeting", "meetings"], minutes: ["the minutes of a meeting", "minutes"], domain_admins: ["an admin of a domain", "admins of domains"], budgets: ["a budget", "budgets"], bills: ["a bill", "bills"], terms: ["a year", "years"], membership: ["applications", "applications"], site_blocks: ["a part of the site", "parts of the site"],
};
export const kinds: { value: string; label: string; tables: string[] }[] = [
  { value: "people", label: "People", tables: ["people", "membership", "domain_admins"] },
  { value: "events", label: "Events", tables: ["events"] },
  { value: "photos", label: "Photos and albums", tables: ["albums", "photos"] },
  { value: "messages", label: "Messages", tables: ["messages"] },
  { value: "content", label: "Site content", tables: ["alumni", "companies", "site_blocks"] },
  { value: "recruitment", label: "Recruitment", tables: ["drives"] },
  { value: "certificates", label: "Certificates", tables: ["certificates"] },
  { value: "sponsors", label: "Sponsors", tables: ["sponsors"] },
  { value: "tasks", label: "Tasks and meetings", tables: ["tasks", "meetings", "minutes"] },
  { value: "money", label: "Money", tables: ["budgets", "bills"] },
  { value: "handover", label: "Handover", tables: ["terms"] },
];
const blocks: Record<string, string> = { goals: "the chapter's goals", product_numbers: "the KIITKatalog numbers" };

/** Column names as a person would say them. The empty ones follow from another change, so they say nothing new. */
const nouns: Record<string, string> = {
  role_title: "title", avatar: "photo", linkedin: "LinkedIn link", github: "GitHub link", instagram: "Instagram link", sort: "order", may_apply: "right to apply",
  starts_at: "start time", ends_at: "end time", precision: "date", link_label: "link", link_href: "link", rsvp_closes_at: "RSVP closing time", sheet_id: "Google Sheet", slug: "address", bring: "packing list",
  date_label: "date", event_id: "event", src: "picture", width: "", height: "", alt: "description", hidden: "visibility", published: "visibility", album_id: "album",
  owner_id: "owner", notes: "notes", state: "status", person_id: "person", then_role: "old role", now_role: "current role", consent: "consent",
  opens_at: "opening time", closes_at: "closing time", intro: "introduction", contact_name: "contact", contact_email: "contact", amount_paise: "amount", in_kind: "goods or services", next_step: "next step", next_on: "next date",
  due_on: "due date", planned_paise: "amount", spent_on: "date", paid_by: "payer", paid_by_name: "payer", file_path: "file", text: "words", started_at: "", ended_at: "",
  mode: "place", link: "link", long: "length", discussed: "discussion", decided: "decisions", next_steps: "next steps", published_at: "place in the history", written_by: "", changed_at: "", file_name: "file", file_size: "",
  decided_by: "", decided_at: "", approved_by: "", approved_at: "", done_at: "", released_at: "", updated_at: "", created_by: "", created_at: "", value: "", meeting_id: "", meeting_line: "",
};
const and = (words: string[]) => (words.length > 1 ? `${words.slice(0, -1).join(", ")} and ${words.at(-1)}` : (words[0] ?? ""));

function thing(e: Entry) {
  const [one, many] = things[e.table] ?? ["something", "things"];
  if (e.table === "site_blocks") return and([...new Set(e.keys.map((k) => blocks[k] ?? one))]);
  if (!e.labels.length) return e.count > 1 ? `${e.count} ${many}` : one;
  const more = e.count - e.labels.length;
  return more > 0 ? `${e.labels.join(", ")} and ${more} more` : and(e.labels);
}

/** What follows the person's name: "changed the venue of Genesis". A few things happen by themselves, and those bring their own beginning. */
export function sentence(e: Entry): { alone: boolean; text: string } {
  const it = thing(e);
  const did = (text: string) => ({ alone: false, text });
  if (e.table === "messages" && e.action === "insert") return { alone: true, text: e.count > 1 ? `${e.count} messages arrived from the contact page` : "A message arrived from the contact page" };
  if (e.table === "people" && e.nobody && e.action === "insert") return { alone: true, text: `${it} ${e.count > 1 ? "were" : "was"} added when signing in or setting up the site` };
  if (e.table === "people" && e.nobody && e.action === "delete") return { alone: true, text: e.count > 1 ? `${e.count} accounts were deleted` : "An account was deleted" };
  if (e.table === "terms") return did(e.action === "insert" ? `opened ${it}` : e.action === "delete" ? `deleted ${it}` : e.changed.includes("ended_at") ? `closed ${it}` : `renamed ${it}`);
  if (e.table === "domain_admins") return did(e.action === "insert" ? "assigned an admin to a domain" : "took an admin off a domain");
  if (e.table === "membership") return did("opened or closed applications");
  if (e.action !== "update") return did(`${e.action === "insert" ? "added" : "deleted"} ${it}`);
  if (e.table === "people" && e.changed.includes("status")) {
    if (e.changed.includes("approved_at")) return did(`approved ${it}`);
    // Changes from before the log kept the new status have no word for it.
    const to = e.changed.find((c) => c.startsWith("status:"))?.slice(7);
    if (e.self) return did(to === "waiting" ? "applied to be a member" : !e.changed.includes("domain") ? "finished their account" : to ? "took back their application" : "applied to be a member, or took it back");
    if (to === "waiting") return did(`put ${it} back in waiting`);
    // Only somebody who was a member has access to lose.
    if (to === "declined") return did(e.changed.includes("access") ? `took ${it} off the team` : `declined ${it}`);
    if (to === "alumni") return did(`marked ${it} as alumni`);
    return did(`moved ${it} to waiting, declined or alumni`);
  }
  if (e.table === "certificates" && e.changed.includes("revoked_at")) return did(`took back or gave back ${it}`);
  if (e.table === "drives" && e.changed.includes("released_at")) return did(`released the results of ${it}`);
  if (e.table === "drives" && e.changed.some((c) => c.startsWith("state:"))) return did(`${e.changed.includes("state:open") ? "opened" : "closed"} ${it}`);
  // Somebody who was in already got another yes, so only the dates of the decision changed.
  if (e.table === "people" && e.changed.length > 0 && e.changed.every((c) => /^(approved|decided)_(by|at)$/.test(c))) return did(`said yes to ${it} again`);
  const what = [...new Set(e.changed.map((c) => nouns[c] ?? c.replaceAll("_", " ")).filter(Boolean))];
  if (!what.length || e.table === "site_blocks") return did(`changed ${it}`);
  return did(e.self && e.table === "people" ? `changed their own ${and(what)}` : `changed the ${and(what)} of ${it}`);
}
