"use server";
import { updateTag } from "next/cache";
import { text } from "@/components/dash/helpers";
import { checkPerson, readRoster, type NewPerson, type RosterLine } from "@/components/dash-people/roster";
import { welcome } from "@/components/dash-people/welcome";
import { listNames, readableError, type PersonStatus } from "@/components/dash-people/words";
import { isTop } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { reason, type Tx } from "@/lib/db";
import { asMe, getMe } from "@/lib/session";
import { tags } from "@/lib/tags";

const PRESIDENT_ONLY = "Only the president and vice president can add people, because it makes them members.";
const top = async () => isTop((await getMe())?.access ?? "guest");

/** Who already has one of these addresses, and what that means for adding them. */
async function known(tx: Tx, emails: string[]) {
  const rows = emails.length ? await tx<{ email: string; id: string; name: string; status: PersonStatus }[]>`
    select v.email, p.id, p.name, p.status from people_private v join people p on p.id = v.person_id where v.email in ${tx(emails)}` : [];
  return new Map(rows.map((r) => [r.email, r]));
}
const clash = (name: string, status: PersonStatus) =>
  status === "approved" ? `${name} is already on the team with this email.`
  : status === "alumni" ? `This is ${name}, who is alumni. Bring them back from their page.`
  : status === "declined" ? `This is ${name}, who was declined. Approve them from their page if that has changed.`
  : null;

/** Adds the new ones and approves the ones who signed in before anyone added them. All of them or none. Returns the ids it approved. */
async function save(tx: Tx, people: NewPerson[]) {
  const there = await known(tx, people.map((p) => p.email));
  const fresh = people.filter((p) => !there.has(p.email));
  for (const p of people) {
    const old = there.get(p.email);
    if (!old) continue;
    const done = await tx`update people set status = 'approved', name = ${p.name}, domain = ${p.domain}, year = ${p.year}, role_title = ${p.title} where id = ${old.id} and status in ('new', 'student', 'waiting') returning id`;
    if (!done.length) throw Object.assign(new Error("duplicate"), { code: "P0001" });
  }
  const approved = [...there.values()].map((r) => r.id);
  if (!fresh.length) return approved;
  const made = await tx<{ id: string; name: string }[]>`insert into people ${tx(fresh.map((p) => ({ name: p.name, domain: p.domain, year: p.year, role_title: p.title, status: "approved" })))} returning id, name`;
  // Rows come back in the order they went in. If that ever stops being true, stop rather than give someone else's email to a person.
  if (made.some((m, i) => m.name !== fresh[i].name)) throw new Error("order");
  await tx`insert into people_private ${tx(made.map((m, i) => ({ person_id: m.id, email: fresh[i].email })))}`;
  return approved;
}

export async function addPerson(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await top())) return failed(PRESIDENT_ONLY);
  const values = { name: text(data, "name"), email: text(data, "email"), domain: text(data, "domain"), year: text(data, "year"), title: text(data, "title") };
  const { person, errors } = checkPerson(values);
  if (Object.keys(errors).length) return failed("Not added yet. Check the fields marked in red.", values, errors);
  try {
    const result = await asMe(async (tx) => {
      const old = (await known(tx, [person.email])).get(person.email);
      const stop = old && clash(old.name, old.status);
      return stop ? { stop } : { approved: await save(tx, [person]) };
    });
    if (result.stop !== undefined) return failed("Not added.", values, { email: result.stop });
    updateTag(tags.people);
    if (result.approved.length) {
      await welcome(result.approved);
      return ok(`${person.name} had already signed in, so they're approved now.`);
    }
  } catch (error) {
    return failed(readableError(reason(error)), values);
  }
  return ok(`Added ${person.name}. The site doesn't mail them, so tell them to sign in with that address.`);
}

export type RosterState = { status: "idle" | "error" | "checked" | "saved"; message?: string; /** What the box holds after this answer. */ text: string; lines: RosterLine[]; heading: boolean; over: number };

/** Two steps through one action: `check` only reads, `save` reads again and adds the lines without problems. */
export async function pasteRoster(_: RosterState, data: FormData): Promise<RosterState> {
  const pasted = text(data, "list").replace(/\r\n?/g, "\n").slice(0, 100_000);
  const blank = { text: pasted, lines: [], heading: false, over: 0 };
  if (!(await top())) return { ...blank, status: "error", message: PRESIDENT_ONLY };
  const { lines, heading, over } = readRoster(pasted);
  if (!lines.length) return { ...blank, status: "error", message: "There's nobody in the list yet. Paste at least one line." };
  let approved: string[] = [];
  try {
    const answer = await asMe(async (tx): Promise<RosterState> => {
      const there = await known(tx, [...new Set(lines.map((l) => l.email).filter(Boolean))]);
      for (const l of lines) {
        const old = there.get(l.email);
        if (!old) continue;
        const stop = clash(old.name, old.status);
        if (old.status === "approved" && !l.problems.length) l.here = true;
        if (stop) l.problems.push(stop);
        else l.note = `Already signed in${old.name === l.name ? "" : ` as ${old.name}`}. This approves them.`;
      }
      const checked = { text: pasted, lines, heading, over };
      if (text(data, "then") !== "save") return { ...checked, status: "checked" };
      const good = lines.filter((l) => !l.problems.length);
      if (!good.length) return { ...checked, status: "checked", message: "There's nothing to add yet. Fix the lines below first." };
      approved = await save(tx, good);
      const later = pasted.split(/\r?\n/).filter((l) => l.trim()).slice(lines.length + Number(heading));
      const rest = [...lines.filter((l) => l.problems.length && !l.here).map((l) => l.raw), ...later];
      const left = rest.length ? ` ${rest.length === 1 ? "One line is" : `${rest.length} lines are`} still in the box.` : "";
      return { ...blank, status: "saved", message: `Added ${good.length > 3 ? `${good.length} people` : listNames(good.map((l) => l.name), 3)}.${left}`, text: rest.join("\n") };
    });
    if (answer.status === "saved") {
      updateTag(tags.people);
      await welcome(approved);
    }
    return answer;
  } catch (error) {
    return { status: "error", message: `Nobody was added. ${readableError(reason(error))}`, text: pasted, lines, heading, over };
  }
}
