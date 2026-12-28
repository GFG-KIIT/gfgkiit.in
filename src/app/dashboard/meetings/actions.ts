"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { text } from "@/components/dash/helpers";
import { readMinutesFile, storeMinutesFile, type Read } from "@/components/dash-meetings/file";
import { isMode, lengthOptions, minuteParts, minutesText, readWhere, type Minutes } from "@/components/dash-meetings/words";
import { runsWork, isId, longText, readDomain } from "@/components/dash-tasks/shared";
import { failed, ok, type ActionState } from "@/lib/action";
import { reason } from "@/lib/db";
import { notesSeen } from "@/lib/notes";
import { allow, DAY } from "@/lib/rate";
import { asMe, getMe, type Me } from "@/lib/session";
import { canStore, removeFile } from "@/lib/storage";

const notYours = "That meeting isn't yours to change, or it's gone.";
const changed = () => revalidatePath("/dashboard/meetings", "layout");

function read(data: FormData, me: Me) {
  const { domain, error } = readDomain(me, text(data, "domain")), picked = text(data, "mode");
  const mode = isMode(picked) ? picked : "offline";
  const { place, link, errors: where } = readWhere(mode, text(data, "place"), text(data, "link"));
  const values = { title: text(data, "title"), domain, at: text(data, "at"), long: text(data, "long"), mode, place, link, agenda: longText(data, "agenda") };
  const errors: Record<string, string> = { ...where };
  if (!values.title) errors.title = "Say what it's about.";
  else if (values.title.length > 140) errors.title = "Keep it under 140 characters.";
  if (error) errors.domain = error;
  if (!lengthOptions.some((l) => l.value === values.long)) errors.long = "Pick how long it takes.";
  if (!/^20\d\d-\d\d-\d\dT\d\d:\d\d:00\+05:30$/.test(values.at) || Number.isNaN(Date.parse(values.at))) errors.at = "Pick the day and the time.";
  if (values.agenda.length > 4000) errors.agenda = "Keep the agenda under 4,000 characters.";
  return { values, errors };
}
const summary = (errors: Record<string, string>) => Object.values(errors)[0];

export async function addMeeting(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me || !runsWork(me)) return failed("Only whoever looks after a domain can do that: its lead and its admins. The core team does the whole chapter's.");
  const { values, errors } = read(data, me);
  if (summary(errors)) return failed("Not set up yet. Check the fields marked in red.", values, errors);
  let id: string;
  try {
    const [row] = await asMe((tx) => tx<{ id: string }[]>`
      insert into meetings (title, domain, starts_at, long, mode, place, link, agenda)
      values (${values.title}, ${values.domain || null}, ${values.at}, ${Number(values.long)}, ${values.mode}, ${values.place || null}, ${values.link || null}, ${values.agenda || null}) returning id`);
    id = row.id;
  } catch (error) {
    return failed(reason(error) === "not_allowed" ? "You can only set up meetings for a domain you look after." : "The meeting wasn't saved. Try again.", values);
  }
  changed();
  redirect(`/dashboard/meetings/${id}`);
}

export async function editMeeting(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me || !runsWork(me)) return failed(notYours);
  const { values, errors } = read(data, me);
  if (summary(errors)) return failed("Not saved yet. Check the fields marked in red.", values, errors);
  const id = text(data, "id");
  try {
    // Minutes of a meeting that hasn't happened would vanish from the page and the history would hold a day to come.
    if (isId(id) && Date.parse(values.at) > Date.now() && (await asMe((tx) => tx`select from minutes where meeting_id = ${id} and published_at is not null`)).length)
      return failed("Not saved yet.", values, { at: "Its minutes are in the history, so it can't move to a time that hasn't come. Take them out of the history first, or set up a new meeting." });
    const rows = isId(id) ? await asMe((tx) => tx`
      update meetings set title = ${values.title}, domain = ${values.domain || null}, starts_at = ${values.at}, long = ${Number(values.long)}, mode = ${values.mode}, place = ${values.place || null}, link = ${values.link || null}, agenda = ${values.agenda || null}
      where id = ${id} returning id`) : [];
    if (!rows.length) return failed(notYours, values);
  } catch {
    return failed("The meeting wasn't saved. Try again.", values);
  }
  changed();
  return ok("Saved. If the time or place changed, tell people: their calendars don't update by themselves.");
}

/** The record is already right by now, so a file that won't delete is not the person's problem. */
const dropFile = (path?: string | null) => { if (path) after(() => removeFile("minutes", path).catch(() => console.error("A file of some minutes was left behind in storage."))); };
const minutesError: Record<string, string> = {
  not_yet: "The meeting hasn't started, so its minutes can't go in the history yet. Save a draft instead.",
  empty_minutes: "There's nothing in the minutes yet. Write something or attach a file first.",
};
/** Keeps the minutes as a draft, adds them to the history, or changes what is there. Never over somebody else's words, because nothing keeps the old ones. */
export async function saveMinutes(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), publish = text(data, "then") === "publish";
  const typed: Minutes = { discussed: longText(data, "discussed") || null, decided: longText(data, "decided") || null, next: longText(data, "next") || null };
  const values = Object.fromEntries(minuteParts.map((p) => [p.name, typed[p.name] ?? ""]));
  const errors = Object.fromEntries(minuteParts.filter((p) => values[p.name].length > p.max).map((p) => [p.name, `Keep this under ${p.max.toLocaleString("en-IN")} characters.`]));
  if (Object.keys(errors).length) return failed("Not saved yet. Check the fields marked in red.", values, errors);
  if (!isId(id)) return failed(notYours, values);
  const picked = data.get("file"), attached = picked instanceof File && picked.size ? picked : null, drop = text(data, "drop") === "on";
  let result: ActionState, file: Read | null = null, stored: string | null = null, old: string | null = null;
  if (attached) {
    // Before the file is touched: may they write these minutes at all, and how many have they sent today?
    const me = await getMe();
    const may = me && (await asMe((tx) => tx`select 1 where app.writes_minutes(${id})`).catch(() => []));
    if (!me || !may || !may.length) return failed(notYours, values);
    if (!canStore()) return failed("Not saved. There's nowhere to keep files yet: storage isn't set up. Take the file out to save the words.", values);
    const read = await readMinutesFile(attached);
    if (typeof read === "string") return failed("Not saved yet.", values, { file: read });
    if (!(await allow("minutes-file", me.personId, 20, DAY))) return failed("Not saved. That's 20 files in a day, which is the most. Try again tomorrow, or write the minutes here.", values);
    file = read;
    try {
      stored = await storeMinutesFile(id, read);
    } catch {
      return failed("The file didn't save, so nothing was changed. Try again.", values);
    }
  }
  try {
    result = await asMe(async (tx): Promise<ActionState> => {
      const [meeting] = await tx`select id from meetings where id = ${id} and app.writes_minutes(id)`;
      if (!meeting) return failed(notYours, values);
      const [now] = await tx<(Minutes & { published: boolean; file: string | null })[]>`select discussed, decided, next_steps as next, published_at is not null as published, file_path as file from minutes where meeting_id = ${id} for update`;
      const mine = notesSeen(minutesText(typed));
      const there = notesSeen(now ? minutesText(now) : null);
      if (there !== text(data, "seen") && there !== mine) return { ...failed("Not saved yet. Somebody else changed the minutes while you were typing. Copy what you want to keep from theirs into yours, then save again.", values), data: { seen: there, theirs: now ? minutesText(now) : "" } };
      const files = file ? { file_path: stored, file_name: file.name, file_size: file.bytes.length } : drop || !now ? { file_path: null, file_name: null, file_size: null } : null;
      const saved = now
        ? await tx`update minutes set discussed = ${typed.discussed}, decided = ${typed.decided}, next_steps = ${typed.next}, published_at = case when ${publish} then now() else published_at end ${files ? tx`, file_path = ${files.file_path}, file_name = ${files.file_name}, file_size = ${files.file_size}` : tx``} where meeting_id = ${id} returning published_at`
        : await tx`insert into minutes (meeting_id, discussed, decided, next_steps, published_at, file_path, file_name, file_size) values (${id}, ${typed.discussed}, ${typed.decided}, ${typed.next}, case when ${publish} then now() end, ${files?.file_path ?? null}, ${files?.file_name ?? null}, ${files?.file_size ?? null}) on conflict (meeting_id) do nothing returning published_at`;
      if (files && saved.length) old = now?.file ?? null;
      if (!saved.length) return failed("Somebody else started these minutes a moment ago. Copy yours, reload the page and add them there.", values);
      return ok(publish && !now?.published ? "In the history. Everyone the meeting was for can read it now." : now?.published ? "Saved. Everyone sees the new version." : "Draft saved. Only whoever runs this meeting can see it.", { seen: mine });
    });
  } catch (error) {
    dropFile(stored);
    return failed(minutesError[reason(error)] ?? "The minutes weren't saved. Try again.", values);
  }
  // Whichever file nobody can reach any more: the one that was replaced, or the new one if it wasn't kept.
  dropFile(result.status === "ok" ? old : stored);
  if (result.status === "ok") changed();
  return result;
}

/** Back to a draft, out of everyone's sight. The words stay. */
export async function hideMinutes(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  try {
    const rows = isId(id) ? await asMe((tx) => tx`update minutes set published_at = null where meeting_id = ${id} and published_at is not null returning meeting_id`) : [];
    if (!rows.length) return failed(notYours);
  } catch {
    return failed("That didn't change. Try again.");
  }
  changed();
  return ok("Out of the history. It's a draft again.");
}

export async function removeMeeting(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  try {
    const rows = isId(id) ? await asMe(async (tx) => {
      const [minutes] = await tx<{ file: string | null }[]>`select file_path as file from minutes where meeting_id = ${id}`;
      return (await tx`delete from meetings where id = ${id} returning id`).map(() => minutes?.file ?? null);
    }) : [];
    if (!rows.length) return failed(notYours);
    dropFile(rows[0]);
  } catch {
    return failed("The meeting wasn't deleted. Try again.");
  }
  changed();
  redirect("/dashboard/meetings");
}

/** One tick in the list of who came. The arguments come from the browser, so nothing about them is trusted. */
export async function markCame(meeting: string, person: string, came: boolean): Promise<ActionState> {
  if (!isId(String(meeting)) || !isId(String(person))) return failed("Reload the page and try again.");
  try {
    const right = await asMe(async (tx) => {
      const [m] = await tx`select id from meetings where id = ${meeting} and app.writes_minutes(id)`;
      if (!m) return false;
      if (came === true) await tx`
        insert into meeting_people (meeting_id, person_id)
        select m.id, p.id from meetings m, people p where m.id = ${meeting} and p.id = ${person} and p.status = 'approved' and (m.domain is null or p.domain = m.domain)
        on conflict do nothing`;
      else await tx`delete from meeting_people where meeting_id = ${meeting} and person_id = ${person}`;
      return true;
    });
    if (!right) return failed(notYours);
  } catch {
    return failed("That tick didn't save. Try again.");
  }
  changed();
  return ok("Saved.");
}
