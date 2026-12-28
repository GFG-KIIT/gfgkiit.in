"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { showMoney, text } from "@/components/dash/helpers";
import { billStates, goodDay, toPaise } from "@/components/dash-money/amounts";
import { readBill, storeBill } from "@/components/dash-money/file";
import { mayEnter } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { reason, type Tx } from "@/lib/db";
import { asMe, getMe } from "@/lib/session";
import { canStore, removeFile } from "@/lib/storage";

const isId = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const topOnly = "Only the president and vice president look after money.";
const who = async () => { const me = await getMe(); return me && mayEnter(me, "money") ? me : null; };
const refresh = () => revalidatePath("/dashboard/money", "layout");
/** The record is already right by now, so a file that won't delete is not the person's problem. */
const dropFile = (path: string | null) => { if (path) after(() => removeFile("bills", path).catch(() => {})); };

/** What both the adding and the correcting form send. `keep` is only offered when correcting. */
async function readForm(data: FormData, payers: string[]) {
  const values = { title: text(data, "title"), amount: text(data, "amount"), day: text(data, "day"), event: text(data, "event"), payer: text(data, "payer"), payerName: text(data, "payerName").replace(/\s+/g, " "), state: text(data, "state") };
  const errors: Record<string, string> = {};
  const paise = toPaise(values.amount);
  if (!values.title) errors.title = "Say what it was for.";
  else if (values.title.length > 140) errors.title = "Keep it under 140 letters.";
  if (!paise) errors.amount = "Type the amount in rupees, such as 1250 or 1250.50.";
  if (!goodDay(values.day)) errors.day = "Pick the day on the bill. It can't be in the future.";
  if (values.event !== "chapter" && !isId(values.event)) errors.event = "Pick the event this was for.";
  if (!payers.includes(values.payer)) errors.payer = "Say who paid.";
  if (values.payer === "other" && !values.payerName) errors.payerName = "Type their name, so they get their money back.";
  if (values.payerName.length > 80) errors.payerName = "Keep the name under 80 letters.";
  return { values, errors, paise: paise ?? 0 };
}
const attached = (data: FormData) => { const file = data.get("file"); return file instanceof File && file.size ? file : null; };

export async function addBill(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await who();
  if (!me) return failed(topOnly);
  const { values, errors, paise } = await readForm(data, ["me", "other", "chapter"]);
  if (Object.keys(errors).length) return failed("Not added yet. Check the fields marked in red.", values, errors);
  const event = values.event === "chapter" ? null : values.event;

  // The same tap sent twice over bad wifi?
  const twice = async (tx: Tx) => (await tx`
    select from bills where added_by = app.me() and event_id is not distinct from ${event}::uuid and title = ${values.title} and amount_paise = ${paise} and spent_on = ${values.day}::date and created_at > now() - interval '10 minutes'`).length > 0;
  const again = failed("You added this same bill a moment ago, so it wasn't added twice. If there really are two, say so in what it was for.", values);

  let stored: string | null = null;
  try {
    // Asked before the file is touched, and once more under a lock, because twins can arrive together.
    if (await asMe(twice)) return again;
    const file = attached(data);
    if (file && canStore()) {
      const read = await readBill(file);
      if (typeof read === "string") return failed("Not added yet.", values, { file: read });
      stored = await storeBill(read);
    }
    const added = await asMe(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext(${`bill:${me.personId}:${values.title}:${paise}:${values.day}`}))`;
      if (await twice(tx)) return false;
      await tx`
        insert into bills (event_id, title, amount_paise, spent_on, paid_by, paid_by_name, state, file_path, added_by)
        values (${event}, ${values.title}, ${paise}, ${values.day}, ${values.payer === "me" ? me.personId : null}, ${values.payer === "other" ? values.payerName : null}, ${values.payer === "chapter" ? "not_needed" : "to_pay_back"}, ${stored}, app.me())`;
      return true;
    });
    if (!added) { dropFile(stored); return again; }
  } catch (error) {
    dropFile(stored);
    return failed(reason(error) === "not_allowed" ? topOnly : "The bill wasn't added. Try again.", values);
  }
  refresh();
  return ok(`Added: ${showMoney(paise)} for ${values.title}. Got another one?`);
}

export async function changeBill(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await who(), id = text(data, "id");
  if (!me || !isId(id)) return failed(topOnly);
  const { values, errors, paise } = await readForm(data, ["keep", "me", "other", "chapter"]);
  if (!(values.state in billStates)) errors.state = "Pick one.";
  if (Object.keys(errors).length) return failed("Not saved yet. Check the fields marked in red.", values, errors);
  // The chapter doesn't owe itself anything.
  const state = values.payer === "chapter" ? "not_needed" : values.state;

  let stored: string | null = null, owed = false;
  try {
    const file = attached(data);
    if (file && canStore()) {
      const read = await readBill(file);
      if (typeof read === "string") return failed("Not saved yet.", values, { file: read });
      stored = await storeBill(read);
    }
    const old = await asMe(async (tx) => {
      const [was] = await tx<{ file_path: string | null; chapter: boolean }[]>`select file_path, state = 'not_needed' and paid_by is null and paid_by_name is null as chapter from bills where id = ${id} for update`;
      if (!was) return null;
      if (was.chapter && values.payer === "keep" && state !== "not_needed") return "nobody" as const;
      // It was the chapter's and now it's a person's, but "Nothing to pay back" is only what the box said before. They're owed, as if it had been added that way.
      owed = was.chapter && values.payer !== "chapter" && state === "not_needed" && values.payer !== "keep";
      await tx`update bills set title = ${values.title}, amount_paise = ${paise}, spent_on = ${values.day}, event_id = ${values.event === "chapter" ? null : values.event}, state = ${owed ? "to_pay_back" : state}, file_path = coalesce(${stored}, file_path) where id = ${id}`;
      if (values.payer !== "keep") await tx`update bills set paid_by = ${values.payer === "me" ? me.personId : null}, paid_by_name = ${values.payer === "other" ? values.payerName : null} where id = ${id}`;
      return was;
    });
    if (!old) { dropFile(stored); return failed("That bill is gone.", values); }
    if (old === "nobody") { dropFile(stored); return failed("Not saved yet.", values, { payer: "The chapter paid this, so nobody is owed. Say who did." }); }
    if (stored) dropFile(old.file_path);
  } catch {
    dropFile(stored);
    return failed("That didn't save. Try again.", values);
  }
  refresh();
  return ok(owed ? "Saved. It's waiting to be paid back now." : "Saved.");
}

/** A note that it happened. The money itself moves outside the site. */
export async function setPaidBack(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), back = text(data, "to") === "paid_back";
  if (!(await who()) || !isId(id)) return failed(topOnly);
  try {
    const [bill] = await asMe((tx) => tx<{ title: string; paise: string }[]>`
      update bills set state = ${back ? "paid_back" : "to_pay_back"} where id = ${id} and state = ${back ? "to_pay_back" : "paid_back"} returning title, amount_paise as paise`);
    refresh();
    if (!bill) return failed("Someone changed that bill first. The list is up to date now.");
    return ok(back ? `${showMoney(bill.paise)} for ${bill.title} is marked paid back.` : `${bill.title} is waiting to be paid back again.`);
  } catch {
    return failed("That didn't save. Try again.");
  }
}

export async function deleteBill(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  if (!(await who()) || !isId(id)) return failed(topOnly);
  let to = "/dashboard/money/chapter";
  try {
    const [bill] = await asMe((tx) => tx<{ file_path: string | null; slug: string | null }[]>`delete from bills b where id = ${id} returning file_path, (select slug from events e where e.id = b.event_id) as slug`);
    if (!bill) return failed("That bill is already gone.");
    dropFile(bill.file_path);
    if (bill.slug) to = `/dashboard/money/events/${bill.slug}`;
  } catch {
    return failed("The bill wasn't deleted. Try again.");
  }
  refresh();
  redirect(to);
}

export async function setBudget(_: ActionState, data: FormData): Promise<ActionState> {
  const event = text(data, "event"), values = { planned: text(data, "planned"), notes: text(data, "notes") };
  if (!(await who()) || !isId(event)) return failed(topOnly, values);
  const paise = values.planned ? toPaise(values.planned) : null;
  if (values.planned && paise === null) return failed("Not saved yet.", values, { planned: "Type the amount in rupees, such as 15000." });
  if (values.notes.length > 2000) return failed("Not saved yet.", values, { notes: "Keep it under 2,000 letters." });
  if (paise === null && values.notes) return failed("Not saved yet.", values, { planned: "Add an amount too, or clear the notes to have no budget." });
  try {
    await asMe((tx) => paise === null
      ? tx`delete from budgets where event_id = ${event}`
      : tx`insert into budgets (event_id, planned_paise, notes) values (${event}, ${paise}, ${values.notes || null}) on conflict (event_id) do update set planned_paise = excluded.planned_paise, notes = excluded.notes`);
  } catch {
    return failed("The budget didn't save. Try again.", values);
  }
  refresh();
  return ok(paise === null ? "No budget now." : `Budget set to ${showMoney(paise)}.`);
}
