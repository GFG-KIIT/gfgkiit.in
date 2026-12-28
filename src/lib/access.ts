/** Who may do what, lowest first. The database enforces the same ladder in supabase/migrations. Safe on client and server. */
export const ladder = ["guest", "member", "lead", "core", "vice_president", "president"] as const;
export type Access = (typeof ladder)[number];
export const atLeast = (mine: Access, needed: Access) => ladder.indexOf(mine) >= ladder.indexOf(needed);
export const accessName: Record<Access, string> = { guest: "Signed in", member: "Member", lead: "Domain lead", core: "Core team", vice_president: "Vice president", president: "President" };
/** The president and the vice president. They decide who is a member, hand out access, and look after sponsors and money. */
export const isTop = (mine: Access) => atLeast(mine, "vice_president");

/** The domain that looks after the other domains. It has no events of its own. */
export const ADMIN = "administration";
type Worker = { access: Access; domain: string | null; /** The domains an admin was assigned to. */ assigned: string[] };

/** Access and domain together: a member or a lead of Administration has another job than a member or a lead of Web. */
export type Role = "guest" | "member" | "admin" | "admin_lead" | "lead" | "core" | "vice_president" | "president";
export const roleOf = (me: Pick<Worker, "access" | "domain">): Role =>
  me.domain === ADMIN && me.access === "member" ? "admin" : me.domain === ADMIN && me.access === "lead" ? "admin_lead" : me.access;

/**
 * The dashboard's rooms, and whose job each one is. This is the only list: the menu, every page, action and download ask it, through mayEnter() and requireRoom().
 * The database refuses the same people again. scripts/check-roles.mjs opens every room as every role.
 */
const top: Role[] = ["vice_president", "president"], hosts: Role[] = ["lead", "core", ...top], everyone: Role[] = ["member", "admin", "admin_lead", ...hosts];
const list = {
  events: { label: "Events", group: "Events", who: hosts },
  scan: { label: "Scan passes", group: "Events", who: hosts },
  photos: { label: "Photos", group: "Events", who: hosts },
  certificates: { label: "Certificates", group: "Events", who: hosts },
  tasks: { label: "Tasks", group: "Work", who: everyone },
  meetings: { label: "Meetings", group: "Work", who: everyone },
  domains: { label: "Domains", group: "Work", who: ["admin", "admin_lead", "lead", ...top] },
  people: { label: "People", group: "People", who: ["admin_lead", "lead", ...top] },
  recruitment: { label: "Recruitment", group: "People", who: ["admin_lead", "lead", ...top] },
  messages: { label: "Messages", group: "Site", who: ["core", ...top] },
  content: { label: "Site content", group: "Site", who: ["core", ...top] },
  sponsors: { label: "Sponsors", group: "Running the chapter", who: top },
  money: { label: "Money", group: "Running the chapter", who: top },
  downloads: { label: "Downloads", group: "Running the chapter", who: top },
  handover: { label: "Handover", group: "Running the chapter", who: ["president"] },
  history: { label: "Change history", group: "Running the chapter", who: top },
} satisfies Record<string, { label: string; group: string; who: Role[] }>;
export type RoomName = keyof typeof list;
export type Room = { href: string; label: string; group: string };
export const mayEnter = (me: Pick<Worker, "access" | "domain">, room: RoomName) => (list[room].who as Role[]).includes(roleOf(me));
/** What the menu shows this person. */
export const roomsFor = (me: Pick<Worker, "access" | "domain">): Room[] =>
  (Object.keys(list) as RoomName[]).filter((room) => mayEnter(me, room)).map((room) => ({ href: `/dashboard/${room}`, label: list[room].label, group: list[room].group }));

/** Says which admin looks after which domain. The same rule as app.heads_admins(). */
export const headsAdmins = (me: Worker) => isTop(me.access) || roleOf(me) === "admin_lead";
/** The domains whose tasks and meetings this person runs, in the order of `all`. The same rule as app.tends(). The core team runs the whole chapter's, which belong to no domain: see forChapter(). */
export function tended<T extends string>(me: Worker, all: readonly T[]): T[] {
  switch (roleOf(me)) {
    case "president": case "vice_president": case "admin_lead": return [...all];
    case "lead": return all.filter((d) => d === me.domain);
    case "admin": return all.filter((d) => me.assigned.includes(d));
    default: return [];
  }
}
/** Tasks and meetings for everyone in the chapter. */
export const forChapter = (me: Pick<Worker, "access">) => atLeast(me.access, "core");
