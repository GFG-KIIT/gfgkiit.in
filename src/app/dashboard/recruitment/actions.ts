"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { text } from "@/components/dash/helpers";
import { fingerprint, nextUnread } from "@/components/dash-recruitment/data";
import { inWords, isId, nameOfDomain, type Question } from "@/components/join/words";
import { isTop, mayEnter } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { domains as allDomains } from "@/lib/content";
import { reason } from "@/lib/db";
import { wired } from "@/lib/env";
import { flushMail } from "@/lib/mail";
import { asMe, getMe } from "@/lib/session";
import { tags } from "@/lib/tags";

const home = "/dashboard/recruitment";
/** `top` for the drive itself, everyone else in the room for the applications to their own domain. */
const allowed = async (top = false) => { const me = await getMe(); return me && (top ? isTop(me.access) : mayEnter(me, "recruitment")) ? me : null; };
const onlyTop = () => failed("Only the president and vice president can do that.");
const onlyLeads = () => failed("Only the lead of the domain can do that.");
const notYours = () => failed(inWords("not_allowed", ""));
const post = () => after(() => flushMail().catch(() => {}));
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Refreshes every page of the room. */
const reload = () => revalidatePath(home, "layout");

// The drive itself (president and vice president) ------------------------------------------------------------------------------------------

export async function saveDrive(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await allowed(true))) return onlyTop();
  const id = text(data, "id");
  const v = { title: text(data, "title"), slug: text(data, "slug").toLowerCase(), intro: text(data, "intro"), opensAt: text(data, "opensAt"), closesAt: text(data, "closesAt") };
  const errors: Record<string, string> = {};
  if (!v.title) errors.title = "Give it a name, such as the term it’s for.";
  else if (v.title.length > 100) errors.title = "Keep it under 100 characters.";
  v.slug ||= v.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  if (!errors.title && !/^[a-z0-9][a-z0-9-]{1,60}$/.test(v.slug)) errors.slug = "Use small letters, numbers and dashes, at least two.";
  else if (v.slug === "new") errors.slug = "Pick another address. This one is used by the dashboard.";
  if (v.intro.length > 1000) errors.intro = `That’s ${v.intro.length - 1000} characters too long.`;
  const [from, to] = [Date.parse(v.opensAt), Date.parse(v.closesAt)];
  if (Number.isNaN(from)) errors.opensAt = "Say when people can start applying.";
  if (Number.isNaN(to)) errors.closesAt = "Say when it closes.";
  else if (to <= from) errors.closesAt = "It has to close after it opens.";
  const domains = allDomains.map((d) => d.slug as string).filter((d) => data.get(`domain-${d}`) === "on");
  // It belongs to the whole group. The first box carries it, so that's where the form puts the reader.
  if (!domains.length) errors[`domain-${allDomains[0].slug}`] = "Pick at least one domain.";

  const questions: Question[] = [];
  for (const key of data.getAll("q").map(String).slice(0, 12)) {
    const label = text(data, `label-${key}`), hint = text(data, `hint-${key}`), max = Number(text(data, `max-${key}`));
    if (!label) errors[`label-${key}`] = "Write the question, or remove it.";
    else if (label.length > 160) errors[`label-${key}`] = "Keep the question under 160 characters.";
    if (hint.length > 200) errors[`hint-${key}`] = "Keep the hint under 200 characters.";
    if (!Number.isInteger(max) || max < 20 || max > 2000) errors[`max-${key}`] = "Pick a number from 20 to 2000.";
    // Answers are kept under the question’s id, so an old question keeps its own.
    questions.push({ id: /^[a-z0-9-]{1,40}$/.test(key) && !questions.some((q) => q.id === key) ? key : randomUUID().slice(0, 8), label, hint, max, required: data.get(`required-${key}`) === "on" });
  }
  if (Object.keys(errors).length) return failed("Not saved yet. Check the fields marked in red.", {}, errors);
  if (questions.reduce((n, q) => n + q.max, 0) > 9000) return failed("Not saved yet. Together the answers can be 9,000 characters at most, so lower a few limits.");

  try {
    const problem = await asMe(async (tx) => {
      const row = { slug: v.slug, title: v.title, intro: v.intro, opens_at: v.opensAt, closes_at: v.closesAt, domains, questions: tx.json(questions) };
      if (!id) {
        await tx`insert into drives ${tx(row)}`;
        return null;
      }
      if (!isId(id)) return notYours();
      const used = await tx<{ domain: string }[]>`
        select domain from applications where drive_id = ${id} and stage <> 'withdrawn' and domain <> all(${domains})
        union select domain from slots where drive_id = ${id} and domain <> all(${domains})`;
      if (used.length) return failed(`Not saved. ${used.map((u) => nameOfDomain(u.domain)).join(", ")} already has applications or interview times, so it has to stay.`);
      const saved = await tx`update drives set ${tx(row)} where id = ${id} returning id`;
      return saved.length ? null : failed(inWords("already_released", ""));
    });
    if (problem) return problem;
  } catch (error) {
    return reason(error) === "duplicate" ? failed("Not saved yet.", {}, { slug: "Another drive already uses this address." }) : failed("The drive wasn’t saved. Try again.");
  }
  updateTag(tags.drives);
  reload();
  if (!id || text(data, "was") !== v.slug) redirect(`${home}/${v.slug}/settings`);
  return ok("Saved.");
}

const moves = {
  open: { from: ["draft", "closed"], done: "It’s open. People can find it on /join." },
  closed: { from: ["open"], done: "Applications are closed. You can decide now." },
} as const;
export async function moveDrive(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await allowed(true))) return onlyTop();
  const id = text(data, "id"), to = text(data, "to");
  if (!isId(id) || (to !== "open" && to !== "closed")) return notYours();
  try {
    const rows = await asMe((tx) => tx`update drives set state = ${to} where id = ${id} and state::text = any(${[...moves[to].from]}) and (${to} = 'closed' or closes_at > now()) returning id`);
    if (!rows.length) return failed(to === "open" ? "It can’t open, because its closing time has passed. Save a later one first." : "It isn’t open any more. Reload the page.");
  } catch {
    return failed("That didn’t save. Try again.");
  }
  updateTag(tags.drives);
  reload();
  return ok(moves[to].done);
}

export async function deleteDrive(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await allowed(true))) return onlyTop();
  const id = text(data, "id");
  if (!isId(id)) return notYours();
  try {
    const rows = await asMe((tx) => tx`delete from drives where id = ${id} and state = 'draft' returning id`);
    if (!rows.length) return failed("Only a draft can be deleted, and this isn’t one any more.");
  } catch {
    return failed("The draft wasn’t deleted. Try again.");
  }
  updateTag(tags.drives);
  reload();
  redirect(home);
}

// Reading ----------------------------------------------------------------------------------------------------------

export async function score(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await allowed())) return onlyLeads();
  const id = text(data, "id"), stars = Number(text(data, "score")), note = text(data, "note"), domain = text(data, "domain");
  if (!isId(id)) return notYours();
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return failed("Pick a score from 1 to 5 first.");
  if (note.length > 1000) return failed("Not saved yet.", {}, { note: `That’s ${note.length - 1000} characters too long.` });
  let to: string | null = null;
  try {
    const done = await asMe(async (tx) => {
      const [row] = await tx<{ drive: string; slug: string }[]>`
        insert into scores (application_id, by_person, score, note)
        select a.id, app.me(), ${stars}::smallint, ${note || null}::text from applications a join drives d on d.id = a.drive_id
        where a.id = ${id} and a.person_id <> app.me() and a.stage <> 'withdrawn' and d.state <> 'released'
        on conflict (application_id, by_person) do update set score = excluded.score, note = excluded.note
        returning (select drive_id from applications where id = application_id) as drive, (select d.slug from applications a join drives d on d.id = a.drive_id where a.id = application_id) as slug`;
      if (!row) return false;
      if (text(data, "then") === "next") {
        const next = await nextUnread(tx, row.drive, domain, id);
        to = next ? `${home}/${row.slug}/read/${next.id}${domain ? `?domain=${encodeURIComponent(domain)}` : ""}` : `${home}/${row.slug}`;
      }
      return true;
    });
    if (!done) return failed("This one can’t be scored any more. It was withdrawn, or the results are out.");
  } catch (error) {
    return failed(inWords(reason(error), "Your score wasn’t saved. Try again."));
  }
  reload();
  if (to) redirect(to);
  return ok("Saved. Other people’s scores are open to you now.");
}

/** One person from their page (`id`), or several from the invite page (`who-<id>` ticked). */
export async function invite(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await allowed())) return onlyLeads();
  const ids = [...new Set([text(data, "id"), ...[...data.keys()].filter((k) => k.startsWith("who-")).map((k) => k.slice(4))].filter(isId))];
  if (!ids.length) return failed("Tick at least one person first.");
  let sent = 0;
  try {
    sent = await asMe(async (tx) => {
      const ready = await tx<{ id: string }[]>`select a.id from applications a join drives d on d.id = a.drive_id where a.id = any(${ids}::uuid[]) and a.stage = 'applied' and a.person_id <> app.me() and d.state <> 'released'`;
      for (const { id } of ready) await tx`select app.invite_to_interview(${id})`;
      return ready.length;
    });
  } catch (error) {
    return failed(inWords(reason(error), "Nobody was invited. Try again."));
  }
  if (!sent) return failed("Nobody was invited. They already have an invitation, or they’ve withdrawn.");
  post();
  reload();
  return ok(`${count(sent, "person", "people")} invited. ${wired.mailsPeople() ? "Their mail is on its way." : "The site doesn’t mail them, so write to them yourself: they pick a time on their page under /join."}`);
}

// Interviews -------------------------------------------------------------------------------------------------------

export async function addSlots(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await allowed();
  if (!me) return onlyLeads();
  const v = { domain: text(data, "domain"), from: text(data, "from"), every: Number(text(data, "every")), many: Number(text(data, "many")), place: text(data, "place"), room: Number(text(data, "room")) };
  const drive = text(data, "drive");
  if (!isId(drive)) return notYours();
  const whole = (n: number, low: number, high: number) => Number.isInteger(n) && n >= low && n <= high;
  const errors: Record<string, string> = {};
  if (!v.domain) errors.domain = "Pick the domain they’re for.";
  const start = Date.parse(v.from);
  if (Number.isNaN(start)) errors.from = "Say when the first one starts.";
  else if (start <= Date.now()) errors.from = "That’s already gone. Pick a later time.";
  if (!whole(v.every, 5, 180)) errors.every = "Pick 5 to 180 minutes.";
  if (!whole(v.many, 1, 60)) errors.many = "Pick 1 to 60 times.";
  if (!whole(v.room, 1, 50)) errors.room = "Pick 1 to 50 people.";
  if (!v.place) errors.place = "Say where, such as a room number or a meeting link.";
  else if (v.place.length > 120) errors.place = "Keep it under 120 characters.";
  if (Object.keys(errors).length) return failed("Not added yet. Check the fields marked in red.", {}, errors);
  let added = 0;
  // One room holds one interview at a time, so a time that runs into another one there is skipped. A lead can't see other domains' times: the database only says that the room is taken.
  try {
    const rows = await asMe((tx) => tx`
      insert into slots (drive_id, domain, starts_at, minutes, place, room_for)
      select d.id, ${v.domain}::text, t.at, ${v.every}::int, ${v.place}::text, ${v.room}::int
      from drives d, lateral (select ${v.from}::timestamptz + make_interval(mins => n * ${v.every}::int) as at from generate_series(0, ${v.many - 1}::int) n) t
      where d.id = ${drive} and d.state <> 'released' and ${v.domain}::text = any(d.domains)
        and not app.room_taken(d.id, ${v.place}::text, t.at, ${v.every}::int)
      returning id`);
    added = rows.length;
  } catch (error) {
    return failed(reason(error) === "not_allowed" ? "You can only add times for your own domain." : "The times weren’t added. Try again.");
  }
  if (!added) return failed("Nothing added. That place already has interviews at those times, or this drive is finished.");
  reload();
  return ok(`${count(added, "time")} added.${added < v.many ? ` ${v.many - added} skipped, because that place already has an interview then.` : ""}`);
}

export async function removeSlot(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await allowed())) return onlyLeads();
  const id = text(data, "id"), evenBooked = text(data, "booked") === "yes";
  if (!isId(id)) return notYours();
  try {
    const rows = await asMe((tx) => tx`delete from slots s where id = ${id} and (${evenBooked} or not exists (select from applications a where a.slot_id = s.id)) returning id`);
    if (!rows.length) return failed("Not removed. Someone has just picked this time, or it’s gone already. Reload the page.");
  } catch {
    return failed("The time wasn’t removed. Try again.");
  }
  reload();
  return ok("Time removed.");
}

// Results ----------------------------------------------------------------------------------------------------------

export async function decide(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await allowed())) return onlyLeads();
  const id = text(data, "id"), decision = text(data, "decision");
  if (!isId(id) || !["yes", "no", "undecided"].includes(decision)) return notYours();
  try {
    // While a drive is open people can still change their domain, and the decision would go along with them.
    const rows = await asMe((tx) => tx`
      insert into reviews (application_id, decision, decided_by)
      select a.id, ${decision}::public.decision, app.me() from applications a join drives d on d.id = a.drive_id
      where a.id = ${id} and a.person_id <> app.me() and a.stage <> 'withdrawn' and (d.state = 'closed' or (d.state = 'open' and now() >= d.closes_at))
      on conflict (application_id) do update set decision = excluded.decision, decided_by = excluded.decided_by returning application_id`);
    if (!rows.length) return failed("That can’t be decided now. The drive is still open, the results are out, or they withdrew.");
  } catch (error) {
    return failed(inWords(reason(error), "The decision wasn’t saved. Try again."));
  }
  reload();
  return ok(decision === "undecided" ? "Back to undecided." : `Saved as a ${decision}. Nobody hears it until the results go out.`);
}

export async function release(_: ActionState, data: FormData): Promise<ActionState> {
  if (!(await allowed(true))) return failed("Only the president and vice president can release the results, because a yes makes someone a member.");
  const id = text(data, "id"), seen = text(data, "seen");
  if (!isId(id)) return notYours();
  let result: { yes: number; no: number } | null;
  try {
    result = await asMe(async (tx) => {
      // Someone may have changed a decision after this list was read, and these mails can’t be called back.
      if ((await fingerprint(tx, id)) !== seen) return null;
      const [row] = await tx<{ result: { yes: number; no: number } }[]>`select app.release_results(${id}) as result`;
      return row.result;
    });
  } catch (error) {
    return failed(inWords(reason(error), "The results weren’t released, and nobody was told. Try again."));
  }
  if (!result) {
    reload();
    return failed("Nothing was released. A decision changed after you opened this page, so read the two lists again.");
  }
  updateTag(tags.people);
  updateTag(tags.drives);
  post();
  reload();
  return ok(`Released: ${result.yes} yes, ${result.no} no. ${wired.mailsPeople() ? "The mails are on their way." : "Everyone sees their answer on their own page. The site doesn’t mail them, so tell them to look."}`);
}
