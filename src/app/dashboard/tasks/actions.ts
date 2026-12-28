"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { text } from "@/components/dash/helpers";
import { forWhom, runsWork, isDay, isId, longText, readDomain } from "@/components/dash-tasks/shared";
import { isTop } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { reason, type Tx } from "@/lib/db";
import { asMe, getMe, type Me } from "@/lib/session";

const leadsOnly = "Only whoever looks after a domain can do that: its lead and its admins. The core team does the whole chapter's.";
const states = { todo: "Back to not started.", doing: "Moved to doing.", done: "Marked done." };

function read(data: FormData, me: Me) {
  const { domain, error } = readDomain(me, text(data, "domain"));
  const values = { title: text(data, "title"), details: longText(data, "details"), domain, owner: text(data, "owner"), due: text(data, "due"), event: text(data, "event") };
  const errors: Record<string, string> = {};
  if (!values.title) errors.title = "Say what needs doing.";
  else if (values.title.length > 140) errors.title = "Keep it under 140 characters. The rest can go in the details.";
  if (values.details.length > 4000) errors.details = "Keep the details under 4,000 characters.";
  if (error) errors.domain = error;
  if (values.owner && !isId(values.owner)) errors.owner = "Pick someone from the list.";
  if (values.due && !isDay(values.due)) errors.due = "Pick a real date.";
  if (values.event && !isId(values.event)) errors.event = "Pick an event from the list.";
  return { values, errors };
}
const wrong = (errors: Record<string, string>) => Object.keys(errors).length > 0;
/** Said in full, because the field may be folded away. The title never is, so its own message is enough. */
const why = ({ title, ...rest }: Record<string, string>) => (title ? "" : ` ${Object.values(rest)[0]}`);

/** The name of someone who can hold this task, or undefined. A domain's tasks go to its own people; whoever already has it may keep it. */
async function holder(tx: Tx, me: Me, owner: string, domain: string, had?: string | null) {
  const [person] = await tx<{ name: string }[]>`
    select name from people where id = ${owner}
    and (id = ${had ?? null} or (status = 'approved' and (${!domain || isTop(me.access)} or domain = ${domain})))`;
  return person?.name;
}
const notTheirs = { owner: "Pick a member of the domain the task is for." };
/** Tasks show up in this room and beside the meeting notes they came from. */
const changed = () => revalidatePath("/dashboard", "layout");

export async function addTask(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me || !runsWork(me)) return failed(leadsOnly);
  const { values, errors } = read(data, me);
  if (wrong(errors)) return failed(`Not added yet.${why(errors)}`, values, errors);

  // From a line of some minutes: which one, so the page can tell it's been done. Read as this person, so only a meeting they may see counts.
  const meeting = text(data, "meeting"), line = longText(data, "line");
  let who: string | undefined;
  try {
    who = await asMe(async (tx) => {
      const name = values.owner ? await holder(tx, me, values.owner, values.domain) : "";
      if (name === undefined) return undefined;
      await tx`
        insert into tasks (title, details, domain, owner_id, due_on, event_id, meeting_id, meeting_line)
        values (${values.title}, ${values.details || null}, ${values.domain || null}, ${values.owner || null}, ${values.due || null}, ${values.event || null},
          (select id from meetings where id = ${isId(meeting) ? meeting : null}), ${line.slice(0, 5000) || null})`;
      return name;
    });
  } catch (error) {
    return failed(reason(error) === "not_allowed" ? "You can only add tasks for a domain you look after." : "The task wasn't added. Try again.", values);
  }
  if (who === undefined) return failed(`Not added yet. ${notTheirs.owner}`, values, notTheirs);
  changed();
  const list = values.domain ? forWhom(values.domain) : "the whole chapter";
  return ok(values.owner === me.personId ? "Added to your tasks." : who ? `Added, and it's with ${who}.` : `Added for ${list}. Nobody has it yet.`);
}

/** The one thing a member may change on their own task. The database refuses anything more. */
export async function moveTask(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), to = text(data, "to");
  if (!isId(id) || !(to === "todo" || to === "doing" || to === "done")) return failed("That task is gone. Reload the page.");
  try {
    const rows = await asMe((tx) => tx`update tasks set state = ${to} where id = ${id} returning id`);
    if (!rows.length) return failed("That task isn't yours to move, or it's gone.");
  } catch {
    return failed("That didn't save. Try again.");
  }
  changed();
  return ok(states[to]);
}

export async function editTask(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me || !runsWork(me)) return failed(leadsOnly);
  const { values, errors } = read(data, me);
  if (wrong(errors)) return failed(`Not saved yet.${why(errors)}`, values, errors);
  const id = text(data, "id");
  if (!isId(id)) return failed("That task is gone. Reload the page.", values);

  let result: "saved" | "gone" | "owner";
  try {
    result = await asMe(async (tx) => {
      const [old] = await tx<{ owner: string | null }[]>`select owner_id as owner from tasks where id = ${id} and app.tends(domain)`;
      if (!old) return "gone";
      if (values.owner && (await holder(tx, me, values.owner, values.domain, old.owner)) === undefined) return "owner";
      await tx`
        update tasks set title = ${values.title}, details = ${values.details || null}, domain = ${values.domain || null},
          owner_id = ${values.owner || null}, due_on = ${values.due || null}, event_id = ${values.event || null}
        where id = ${id}`;
      return "saved";
    });
  } catch {
    return failed("The task wasn't saved. Try again.", values);
  }
  if (result === "gone") return failed("That task isn't yours to change, or it's gone.", values);
  if (result === "owner") return failed(`Not saved yet. ${notTheirs.owner}`, values, notTheirs);
  changed();
  return ok("Saved.");
}

export async function removeTask(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  try {
    const rows = isId(id) ? await asMe((tx) => tx`delete from tasks where id = ${id} returning id`) : [];
    if (!rows.length) return failed("You can't delete that task, or it's already gone.");
  } catch {
    return failed("The task wasn't deleted. Try again.");
  }
  changed();
  redirect("/dashboard/tasks");
}
