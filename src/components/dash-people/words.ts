import { domains } from "@/lib/content";
import { type Access, atLeast, isTop } from "@/lib/access";
import type { Tx } from "@/lib/db";
import type { Me } from "@/lib/session";

export type PersonStatus = Me["status"];
export const isId = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
export const domainOptions = domains.map((d) => ({ value: d.slug as string, label: d.name }));
export const domainLabel = (slug: string | null) => (slug ? (domainOptions.find((d) => d.value === slug)?.label ?? slug) : null);
export const yearOptions = [{ value: "1", label: "1st year" }, { value: "2", label: "2nd year" }, { value: "3", label: "3rd year" }, { value: "4", label: "4th year" }];
export const yearLabel = (year: number | null) => (year ? yearOptions[year - 1]?.label : null);
/** "Asha", "Asha and Ravi", "Asha, Ravi and 3 more". */
export function listNames(names: string[], most = 2) {
  if (names.length <= most) return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");
  return `${names.slice(0, most).join(", ")} and ${names.length - most} more`;
}

/** The same rule as guard_people in the database, so nobody sees a button it would refuse. */
export function mayChange(me: Pick<Me, "personId" | "access" | "domain">, them: { id: string; access: Access; domain: string | null }) {
  if (me.access === "president") return true;
  if (them.id === me.personId) return isTop(me.access);
  const runsThem = isTop(me.access) || (me.access === "lead" && them.domain !== null && them.domain === me.domain);
  return runsThem && !atLeast(them.access, me.access);
}

/** Someone waiting can still change their name and domain. This goes out with the list and comes back with the approval, so only what was read gets approved. */
export const asSeen = (tx: Tx) => tx`md5(concat_ws('|', p.id, p.name, p.domain))`;

/** Who answers an application: the top two, and a lead for their own domain. Nobody else sees it. */
export const decides = (me: Pick<Me, "access" | "domain">, domain: string | null) => isTop(me.access) || (me.access === "lead" && domain !== null && domain === me.domain);

/** Part of a select from people p: whether the reader answered this person less than an hour ago. */
export const justAnswered = (tx: Tx) => tx`coalesce(p.decided_by = app.me() and p.decided_at > now() - interval '1 hour', false)`;
/** A lead can take back their own answer for an hour. The same rule as guard_people in the database. The top two have their own buttons. */
export const mayUndo = (me: Pick<Me, "personId" | "access" | "domain">, them: { id: string; status: string; access: Access; domain: string | null; justAnswered: boolean }) =>
  me.access === "lead" && them.justAnswered && ["approved", "declined"].includes(them.status) && !atLeast(them.access, "lead") && them.id !== me.personId && them.domain !== null && them.domain === me.domain;

/** Names are public and roll numbers never are. Sign-up says the same, in readProfile(). */
export const NO_NUMBERS = "Just the name. Leave the roll number out, because names are public.";

/** What each level can do. Keep in step with the policies in supabase/migrations. */
export const levels: { value: Exclude<Access, "guest">; label: string; can: string }[] = [
  { value: "member", label: "Member", can: "Shows on the members wall. Sees the tasks, meetings and minutes of their own domain. In Administration, also looks after the domains they're assigned to." },
  { value: "lead", label: "Domain lead", can: "Runs one domain: approves who applied to it, and runs its events, photos, meetings and tasks. In Administration, looks after every domain and says which admin has which, and has no events." },
  { value: "core", label: "Core team", can: "Runs every event, with its photos, doors and certificates. Reads messages, edits the site's content, and runs the whole chapter's tasks and meetings. Doesn't see applications, members' details or money." },
  { value: "vice_president", label: "Vice president", can: "Everything the president can do, except changing a president or vice president, and the yearly handover." },
  { value: "president", label: "President", can: "Everything, including who is a member, who has access, sponsors, money and the yearly handover. They can take your access away too." },
];

/** The words the database raises, as sentences. */
export function readableError(word: string) {
  switch (word) {
    case "not_allowed": return "You can't make that change. The president and vice president decide who stays a member and who has access. A lead answers whoever applied to their own domain, and can take that answer back for an hour.";
    case "last_president": return "That would leave the chapter without a president. Make someone else president first.";
    case "name_is_fixed": return "Your name is fixed once you're approved. Ask the president to change it.";
    case "domain_is_fixed": return "Only the president or vice president can move someone to another domain.";
    case "duplicate": return "That email already belongs to someone here. Search for them in People.";
    case "invalid": return "One of those answers doesn't fit. Check for something too long or missing.";
    case "sign_in_needed": return "You've been signed out. Sign in again, then retry.";
    default: return "That didn't save. Try again.";
  }
}
