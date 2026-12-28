"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { text } from "@/components/dash/helpers";
import { isStage, toPaise } from "@/components/dash-sponsors/shared";
import { isDay, isId, longText } from "@/components/dash-tasks/shared";
import { mayEnter } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import type { Tx } from "@/lib/db";
import { saveOver } from "@/lib/notes";
import { asMe, getMe } from "@/lib/session";

type Errors = Record<string, string>;
const summary = (errors: Errors) => Object.values(errors)[0];
const checkFields = "Not saved yet. Check the fields marked in red.";
const gone = "That sponsor is gone. Go back to the list.";

/** Checks the person, runs the work as them, and turns every way it can go wrong into a sentence. `work` answers with how many rows it changed, or with the whole answer. */
async function change(work: (tx: Tx) => Promise<number | ActionState | null>, says: { done: string; none: string; broke: string }, values: Record<string, string> = {}): Promise<ActionState> {
  const me = await getMe();
  if (!me || !mayEnter(me, "sponsors")) return failed("Only the president and vice president look after sponsors.", values);
  let result: number | ActionState | null;
  try {
    result = await asMe(work);
    if (!result) return failed(says.none, values);
  } catch {
    return failed(says.broke, values);
  }
  revalidatePath("/dashboard/sponsors", "layout");
  return typeof result === "number" ? ok(says.done) : result;
}

export async function addSponsor(_: ActionState, data: FormData): Promise<ActionState> {
  const name = text(data, "name");
  const wrong = !name ? "Type the sponsor's name." : name.length > 100 ? "Keep the name under 100 characters." : "";
  if (wrong) return failed("Not added yet.", { name }, { name: wrong });
  const twice = "That name is already on the list. If it's for something else, add the event or year to the name.";
  return change(async (tx) => {
    // The same tap sent twice waits here, so the second one finds the first.
    await tx`select pg_advisory_xact_lock(hashtext('sponsor:' || lower(${name})))`;
    return (await tx`insert into sponsors (name) select ${name} where not exists (select from sponsors where lower(btrim(name)) = lower(${name})) returning id`).length;
  }, { done: `${name} is on the list, under To ask.`, none: twice, broke: "Not added. Try again." }, { name });
}

export async function saveNext(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), stage = text(data, "stage"), next = text(data, "next"), on = text(data, "on");
  const values = { stage, next, on }, errors: Errors = {};
  if (!isStage(stage)) errors.stage = "Pick where things stand.";
  if (next.length > 200) errors.next = "Keep it under 200 characters.";
  if (on && !isDay(on)) errors.on = "Pick a real date.";
  if (on && !next) errors.next = "Say what happens that day.";
  if (summary(errors)) return failed(checkFields, values, errors);
  if (!isId(id)) return failed(gone, values);
  return change(async (tx) => (await tx`update sponsors set stage = ${stage}, next_step = ${next || null}, next_on = ${on || null} where id = ${id} returning id`).length, { done: "Saved.", none: gone, broke: "That didn't save. Try again." }, values);
}

export async function saveDetails(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  const values = { name: text(data, "name"), contact: text(data, "contact"), email: text(data, "email"), event: text(data, "event"), owner: text(data, "owner"), amount: text(data, "amount"), kind: text(data, "kind") };
  const errors: Errors = {}, paise = values.amount ? toPaise(values.amount) : null;
  if (!values.name) errors.name = "A sponsor needs a name.";
  else if (values.name.length > 100) errors.name = "Keep the name under 100 characters.";
  if (values.contact.length > 80) errors.contact = "Keep it under 80 characters.";
  if (values.email && (values.email.length > 160 || !/^[^\s@,;:<>()"]+@[^\s@,;:<>()"]+\.[^\s@,;:<>()".]{2,}$/.test(values.email))) errors.email = "That doesn't look like an email address.";
  if (values.event && !isId(values.event)) errors.event = "Pick an event from the list.";
  if (values.owner && !isId(values.owner)) errors.owner = "Pick someone from the list.";
  if (values.amount && paise === null) errors.amount = "Write it in rupees, like 25,000.";
  if (values.kind.length > 200) errors.kind = "Keep it under 200 characters.";
  if (summary(errors)) return failed(checkFields, values, errors);
  if (!isId(id)) return failed(gone, values);
  return change(async (tx) => (await tx`
    update sponsors set name = ${values.name}, contact_name = ${values.contact || null}, contact_email = ${values.email || null}, event_id = ${values.event || null},
      owner_id = ${values.owner || null}, amount_paise = ${paise}, in_kind = ${values.kind || null}
    where id = ${id} and (${values.owner || null}::uuid is null or owner_id = ${values.owner || null} or exists (select from people where id = ${values.owner || null} and status = 'approved'))
    returning id`).length, { done: "Saved.", none: "Not saved. The sponsor or the person you picked is gone. Reload the page.", broke: "That didn't save. Try again." }, values);
}

export async function saveNotes(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), notes = longText(data, "notes");
  if (notes.length > 4000) return failed(checkFields, { notes }, { notes: "Keep the notes under 4,000 characters." });
  if (!isId(id)) return failed(gone, { notes });
  return change((tx) => saveOver(tx, "sponsors", id, notes, text(data, "seen"), "Notes saved."), { done: "", none: gone, broke: "The notes weren't saved. Try again." }, { notes });
}

export async function addPromise(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), what = text(data, "what"), due = text(data, "due");
  const values = { what, due }, errors: Errors = {};
  if (!what) errors.what = "Say what we promised.";
  else if (what.length > 200) errors.what = "Keep it under 200 characters.";
  if (due && !isDay(due)) errors.due = "Pick a real date.";
  if (summary(errors)) return failed("Not added yet.", values, errors);
  if (!isId(id)) return failed(gone, values);
  return change(async (tx) => (await tx`insert into sponsor_promises (sponsor_id, what, due_on) select id, ${what}, ${due || null}::date from sponsors where id = ${id} returning id`).length, { done: "Added.", none: gone, broke: "Not added. Try again." }, values);
}

export async function tickPromise(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), done = text(data, "done") === "yes";
  if (!isId(id)) return failed("That promise is gone. Reload the page.");
  return change(async (tx) => (await tx`update sponsor_promises set done_at = ${done ? tx`coalesce(done_at, now())` : null} where id = ${id} returning id`).length, { done: done ? "Marked delivered." : "Back on the list of what we owe.", none: "That promise is gone. Reload the page.", broke: "That didn't save. Try again." });
}

export async function removePromise(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  if (!isId(id)) return failed("That promise is already gone.");
  return change(async (tx) => (await tx`delete from sponsor_promises where id = ${id} returning id`).length, { done: "Removed.", none: "That promise is already gone.", broke: "It wasn't removed. Try again." });
}

export async function removeSponsor(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  if (!isId(id)) return failed(gone);
  const result = await change(async (tx) => (await tx`delete from sponsors where id = ${id} returning id`).length, { done: "Deleted.", none: gone, broke: "It wasn't deleted. Try again." });
  if (result.status === "error") return result;
  redirect("/dashboard/sponsors");
}
