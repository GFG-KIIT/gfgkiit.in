"use server";
import { refresh, updateTag } from "next/cache";
import { after } from "next/server";
import { text } from "@/components/dash/helpers";
import { welcome } from "@/components/dash-people/welcome";
import { asSeen, domainLabel, isId, levels, listNames, NO_NUMBERS, readableError } from "@/components/dash-people/words";
import { atLeast, isTop, type Access } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { asSystem, reason } from "@/lib/db";
import { wired } from "@/lib/env";
import { asMe, getMe } from "@/lib/session";
import { removeFile } from "@/lib/storage";
import { tags } from "@/lib/tags";

const LEADS_ONLY = "Only domain leads and up can do that.", TOP_ONLY = "Only the president and vice president can do that.";
type Named = { id: string; name: string };

async function lead() {
  const me = await getMe();
  return me && atLeast(me.access, "lead") ? me : null;
}
async function topTwo() {
  const me = await getMe();
  return me && isTop(me.access) ? me : null;
}
/** Whoever may answer applications. A lead only for their own domain, which the database holds to. Nobody else reads them. */
async function decider() {
  const me = await getMe();
  return me && (isTop(me.access) || (me.access === "lead" && me.domain)) ? me : null;
}
const NOT_YOURS = "Only the domain's lead, the president and the vice president can answer that.";
/** A welcome that hasn't left yet would be wrong now. The queue belongs to the system, so nobody signed in can reach it. */
const unwelcome = (people: Named[]) => asSystem((tx) => tx`delete from mail_queue where dedupe_key in ${tx(people.map((p) => `welcome:${p.id}`))} and sent_at is null`).catch(() => {});
/** Google's own picture isn't in our storage, so then there's no file to delete. */
const dropFile = (avatar: string | null | undefined) => { if (avatar?.includes("/avatars/")) after(() => removeFile("avatars", avatar).catch(() => console.error("an avatar was left behind"))); };
const idsIn = (data: FormData) => [...new Set(text(data, "ids").split(",").filter(isId))].slice(0, 200);

/** Whether any KIIT student can ask to be a member, or only the people picked with letApply(). */
export async function openApplications(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await topTwo())) return failed("Only the president and vice president open and close applications.");
  const open = text(data, "open") === "yes";
  try {
    const done = await asMe((tx) => tx`update membership set open_to_everyone = ${open} returning one`);
    if (!done.length) return failed("That didn't change. Try again.");
  } catch (error) {
    return failed(readableError(reason(error)));
  }
  updateTag(tags.drives); // /join says whether they're open.
  refresh();
  return ok(open ? "Applications are open. Any KIIT student can apply on /join now." : "Applications are closed. Whoever has applied already is still in the list.");
}

/** Lets one person ask while applications are closed to everybody else. */
export async function letApply(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await topTwo())) return failed("Only the president and vice president pick who can apply.");
  const may = text(data, "may") === "yes";
  try {
    const [person] = await asMe((tx) => tx<Named[]>`update people set may_apply = ${may} where id::text = ${text(data, "id")} and status in ('new', 'student', 'declined') returning id, name`);
    if (!person) return failed("That didn't change. They may have applied already.");
    refresh();
    return ok(may ? `${person.name} can apply now. No mail is sent, so tell them to open /join.` : `${person.name} can't apply any more.`);
  } catch (error) {
    return failed(readableError(reason(error)));
  }
}

export async function approvePeople(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await decider();
  if (!me) return failed(NOT_YOURS);
  // A lead answers who applied. Making a member of anyone else is for the top two.
  const from = isTop(me.access) ? ["new", "student", "waiting", "declined"] : ["waiting"];
  const ids = idsIn(data);
  if (!ids.length) return failed("Pick someone first.");
  const seen = text(data, "seen").split(",").slice(0, 200);
  let done: Named[];
  try {
    done = await asMe((tx) => tx<Named[]>`update people p set status = 'approved' where id in ${tx(ids)} and ${asSeen(tx)} in ${tx(seen)} and status::text in ${tx(from)} and domain is not null returning id, name`);
  } catch (error) {
    return failed(readableError(reason(error)));
  }
  if (!done.length) {
    refresh(); // So the next press is about what's there now.
    return failed("Nobody was approved. Someone else got there first, or their name or domain just changed. Look again before you approve.");
  }
  updateTag(tags.people);
  const welcomed = await welcome(done.map((p) => p.id));
  const missed = ids.length - done.length;
  const mail = !wired.mailsPeople() || welcomed === null ? "No welcome mail went out, so tell them yourself." : !welcomed ? "They've had a welcome mail before, so no new one goes out." : welcomed > 1 ? "Welcome mails are on their way." : "A welcome mail is on its way.";
  return ok(`Approved ${listNames(done.map((p) => p.name))}. ${mail}${missed ? ` ${missed} had changed in the meantime.` : ""}`, { done: done.map((p) => p.id).join() });
}

/** `off` takes a member off the team, which only the top two may do. Their photo goes too: they couldn't reach it any more. */
export async function declinePeople(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await decider();
  if (!me) return failed(NOT_YOURS);
  const off = text(data, "off") === "yes";
  if (off && !isTop(me.access)) return failed(TOP_ONLY);
  const ids = idsIn(data);
  if (!ids.length) return failed("Pick someone first.");
  try {
    const { done, photos } = await asMe(async (tx) => {
      const photos = off ? await tx<{ avatar: string }[]>`select avatar from people where id in ${tx(ids)} and status = 'approved' and avatar is not null for update` : [];
      const done = off
        ? await tx<Named[]>`update people set status = 'declined', avatar = null where id in ${tx(ids)} and status = 'approved' returning id, name`
        : await tx<Named[]>`update people set status = 'declined' where id in ${tx(ids)} and status = 'waiting' returning id, name`;
      return { done, photos };
    });
    if (!done.length) return failed(off ? "That didn't change. They may have left the team already." : "Nobody was declined. Someone else may have got there first.");
    updateTag(tags.people);
    await unwelcome(done);
    photos.forEach((p) => dropFile(p.avatar));
    const names = listNames(done.map((p) => p.name));
    return ok(off ? `${names} ${done.length > 1 ? "are" : "is"} off the team. No mail is sent.` : `Declined ${names}. No mail is sent.`, { done: done.map((p) => p.id).join() });
  } catch (error) {
    return failed(readableError(reason(error)));
  }
}

/** Takes back an approval or a decline. A lead can do this for an hour, and only with their own answer. */
export async function putBack(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await decider())) return failed(NOT_YOURS);
  const ids = idsIn(data);
  if (!ids.length) return failed("Pick someone first.");
  try {
    const done = await asMe((tx) => tx<Named[]>`update people set status = 'waiting' where id in ${tx(ids)} and status in ('approved', 'declined') returning id, name`);
    if (!done.length) return failed("That can't be undone any more. Someone else may have changed it.");
    updateTag(tags.people);
    await unwelcome(done);
    return ok(`${listNames(done.map((p) => p.name))} ${done.length > 1 ? "are" : "is"} waiting again.`, { done: done.map((p) => p.id).join() });
  } catch (error) {
    return failed(readableError(reason(error)));
  }
}

async function move(data: FormData, from: "approved" | "alumni", to: "approved" | "alumni", said: (name: string) => string): Promise<ActionState> {
  const me = await topTwo();
  const id = text(data, "id");
  if (!me) return failed(TOP_ONLY);
  if (id === me.personId) return failed("Someone else has to do this for you.");
  try {
    const [person] = await asMe((tx) => tx<Named[]>`update people set status = ${to} where id::text = ${id} and status = ${from} returning id, name`);
    if (!person) return failed("That didn't change. They may have moved already.");
    updateTag(tags.people);
    if (to === "alumni") await unwelcome([person]);
    return ok(said(person.name));
  } catch (error) {
    return failed(readableError(reason(error)));
  }
}
export async function markAlumni(_: ActionState, data: FormData) {
  return move(data, "approved", "alumni", (name) => `${name} is alumni now.`);
}
export async function bringBack(_: ActionState, data: FormData) {
  return move(data, "alumni", "approved", (name) => `${name} is back, as a member.`);
}

export async function saveDetails(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await lead();
  if (!me) return failed(LEADS_ONLY);
  const id = text(data, "id");
  const top = isTop(me.access);
  const values = { name: text(data, "name").replace(/\s+/g, " "), domain: text(data, "domain"), year: text(data, "year"), title: text(data, "title"), sort: text(data, "sort") };
  const errors: Record<string, string> = {};
  if (!values.name) errors.name = "They need a name.";
  else if (/\d/.test(values.name)) errors.name = NO_NUMBERS;
  else if (values.name.length > 80) errors.name = "Keep it under 80 characters.";
  // A lead keeps people in their own domain, so whatever their form says about it is ignored.
  if (top && values.domain && !domainLabel(values.domain)) errors.domain = "Pick a domain from the list.";
  if (values.year && !/^[1-4]$/.test(values.year)) errors.year = "Pick a year from the list.";
  if (top && !values.title) errors.title = "Everyone has a title. Most people are \"Member\".";
  else if (top && values.title.length > 60) errors.title = "Keep it under 60 characters.";
  if (top && !/^\d{1,4}$/.test(values.sort)) errors.sort = "Use a whole number from 0 to 9999.";
  try {
    const result = await asMe(async (tx) => {
      const [old] = await tx<{ access: Access; status: string }[]>`select access, status from people where id::text = ${id}`;
      if (!old) return "gone";
      if (top && !values.domain && ["waiting", "approved"].includes(old.status) && !atLeast(old.access, "core")) errors.domain = "Pick a domain. Only the core team can go without one.";
      if (Object.keys(errors).length) return "check";
      const saved = await tx`
        update people set ${tx({ name: values.name, year: Number(values.year) || null, ...(top ? { domain: values.domain || null, role_title: values.title, sort: Number(values.sort) } : {}) })}
        where id::text = ${id} returning id`;
      return saved.length ? "saved" : "gone";
    });
    if (result === "check") return failed("Not saved yet. Check the fields marked in red.", values, errors);
    if (result === "gone") return failed("They're not yours to change, or they've been deleted.", values);
  } catch (error) {
    return failed(readableError(reason(error)), values);
  }
  updateTag(tags.people);
  return ok("Saved.");
}

export async function setAccess(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me || !isTop(me.access)) return failed("Only the president and vice president can change access.");
  const level = levels.find((l) => l.value === text(data, "access"));
  if (!level) return failed("Pick a level first.");
  if (isTop(level.value) && me.access !== "president") return failed("Only a president can make someone president or vice president.");
  try {
    const answer = await asMe(async (tx) => {
      const [them] = await tx<{ name: string; domain: string | null; status: string }[]>`select name, domain, status from people where id::text = ${text(data, "id")}`;
      if (!them || them.status !== "approved") return failed("Approve them first. Only approved people can have access.");
      if (level.value === "lead" && !them.domain) return failed("Pick their domain first, so they have something to lead.");
      const saved = await tx`update people set access = ${level.value} where id::text = ${text(data, "id")} and status = 'approved' returning id`;
      return saved.length ? ok(`${them.name} now has ${level.label.toLowerCase()} access.`) : failed("That didn't change. Try again.");
    });
    if (answer.status === "ok") updateTag(tags.people);
    return answer;
  } catch (error) {
    return failed(readableError(reason(error)));
  }
}

export async function removePhoto(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await lead())) return failed(LEADS_ONLY);
  const id = text(data, "id");
  try {
    const old = await asMe(async (tx) => {
      const [had] = await tx<{ avatar: string | null }[]>`select avatar from people where id::text = ${id} for update`;
      const saved = await tx`update people set avatar = null where id::text = ${id} returning id`;
      return saved.length ? had?.avatar : undefined;
    });
    if (old === undefined) return failed("They're not yours to change, or they've been deleted.");
    updateTag(tags.people);
    dropFile(old);
    return ok("Photo removed.");
  } catch (error) {
    return failed(readableError(reason(error)));
  }
}
