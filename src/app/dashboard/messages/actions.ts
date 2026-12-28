"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { text } from "@/components/dash/helpers";
import { isId } from "@/components/dash-people/words";
import { mayEnter } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { asSystem } from "@/lib/db";
import { saveOver } from "@/lib/notes";
import { asMe, getMe } from "@/lib/session";

const CORE_ONLY = "Only the core team can handle messages.";
const GONE = "That message is gone. Someone may have deleted it.";
const TRY = "That didn't save. Try again.";
async function core() {
  const me = await getMe();
  return me && mayEnter(me, "messages") ? me : null;
}
const fresh = () => revalidatePath("/dashboard/messages", "layout");

/** `had` is who the page said has it, so two people pressing at once don't both think it's theirs. */
export async function takeMessage(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await core();
  if (!me) return failed(CORE_ONLY);
  try {
    const rows = await asMe((tx) => tx`
      update messages set owner_id = ${me.personId}, state = case when state = 'new' then 'open'::message_state else state end
      where id::text = ${text(data, "id")} and coalesce(owner_id::text, '') = ${text(data, "had")} returning id`);
    fresh();
    return rows.length ? ok("It's yours.") : failed("Someone else just took it, or it was deleted.");
  } catch {
    return failed(TRY);
  }
}

export async function giveMessage(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await core())) return failed(CORE_ONLY);
  const to = text(data, "owner");
  if (!isId(to)) return failed("Pick someone first.", { owner: to }, { owner: "Pick someone from the core team." });
  try {
    const answer = await asMe(async (tx) => {
      const [person] = await tx<{ name: string }[]>`select name from people where id = ${to} and status = 'approved' and access >= 'core'`;
      if (!person) return failed("They can't open messages any more. Pick someone else.");
      const rows = await tx`update messages set owner_id = ${to}, state = case when state = 'new' then 'open'::message_state else state end where id::text = ${text(data, "id")} returning id`;
      return rows.length ? ok(`${person.name} has it now.`) : failed(GONE);
    });
    fresh();
    return answer;
  } catch {
    return failed(TRY);
  }
}

export async function saveNote(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await core())) return failed(CORE_ONLY);
  const notes = text(data, "notes").replace(/\r\n/g, "\n");
  if (notes.length > 2000) return failed("Not saved yet.", { notes }, { notes: "Keep it under 2000 characters." });
  const id = text(data, "id");
  let result: ActionState | null;
  try {
    result = isId(id) ? await asMe((tx) => saveOver(tx, "messages", id, notes, text(data, "seen"), notes ? "Note saved." : "Note cleared.")) : null;
  } catch {
    return failed(TRY, { notes });
  }
  if (result?.status === "ok") fresh();
  return result ?? failed(GONE, { notes });
}

async function setState(data: FormData, done: boolean): Promise<ActionState> {
  if (!(await core())) return failed(CORE_ONLY);
  try {
    const rows = await asMe((tx) => tx`
      update messages set state = ${done ? tx`'done'` : tx`case when owner_id is null then 'new'::message_state else 'open'::message_state end`}
      where id::text = ${text(data, "id")} returning id`);
    if (!rows.length) return failed(GONE);
  } catch {
    return failed(TRY);
  }
  fresh();
  return ok(done ? "Marked done." : "Opened again.");
}
export async function finishMessage(_: ActionState, data: FormData) {
  return setState(data, true);
}
export async function reopenMessage(_: ActionState, data: FormData) {
  return setState(data, false);
}

export async function deleteMessage(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await core())) return failed(CORE_ONLY);
  const id = text(data, "id");
  try {
    const rows = await asMe((tx) => tx`delete from messages where id::text = ${id} returning id`);
    if (!rows.length) return failed("It's already gone.");
    // Its mails hold the same words. asSystem, because nobody may touch the mail queue, and the database has just said this person may delete the message.
    await asSystem((tx) => tx`delete from mail_queue where dedupe_key in ${tx([`contact:${id}`, `thanks:${id}`])}`).catch(() => console.error("A deleted message's mail was left in the queue."));
  } catch {
    return failed("The message wasn't deleted. Try again.");
  }
  fresh();
  redirect("/dashboard/messages");
}
