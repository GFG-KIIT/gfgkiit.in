"use server";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { text } from "@/components/dash/helpers";
import { slugFrom } from "@/components/dash-events/slug";
import { atLeast, mayEnter } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { asSystem, reason, type Tx } from "@/lib/db";
import { wired } from "@/lib/env";
import { mailRoom } from "@/lib/mail/queue";
import { asMe, getMe, getUserId } from "@/lib/session";
import { emptySheet, syncSheet } from "@/lib/sheets";
import { tags } from "@/lib/tags";
import { afterwards, eventSeen, isId, loadEvent } from "./data";
import { readEvent } from "./read";

const NOT_YOURS = "You can't change this event. It belongs to another domain, or it's gone.";
const SIGNED_OUT = "You've been signed out, so nothing was changed. Sign in from another tab, then press this again.";
const refused = async (values?: Record<string, string>) => failed((await getUserId()) ? NOT_YOURS : SIGNED_OUT, values);
const home = (id: string) => `/dashboard/events/${id}`;
const typed = (data: FormData) => Object.fromEntries([...data].filter((pair): pair is [string, string] => typeof pair[1] === "string"));
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

/** The public pages, and the album every past event has. */
function siteChanged() {
  updateTag(tags.events);
  updateTag(tags.albums);
}
function saveError(error: unknown, values: Record<string, string>): ActionState {
  const why = reason(error);
  if (why === "duplicate") return failed("Not saved. Another event already has that address.", values, { slug: "Another event already has this address. Add the year or a number to yours." });
  if (why === "president_only") return failed("Not saved. An event for the whole chapter goes live by the president's switch, and can't change hands before that. Save it as a draft for the whole chapter.", values);
  if (why === "not_your_domain" || why === "not_allowed") return failed("Not saved. You can only run events for your own domain.", values);
  if (why === "invalid") return failed("Not saved. Something in the form doesn't fit. Check the longer fields and the dates.", values);
  return failed("Not saved. Try again in a moment.", values);
}

/** An album of its own at /memories/<slug>. An event there would push it off the site, because a finished event's page is its album. */
const albumHas = async (tx: Tx, slug: string) => (await tx`select from albums where slug = ${slug} and event_id is null`).length > 0;
const addressTaken = (values: Record<string, string>) => ["Not saved. A photo album already has that address.", values, { slug: "A photo album already has this address. Add the year or a number to yours." }] as const;

export async function createEvent(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe(), values = typed(data);
  if (!me) return failed(SIGNED_OUT, values);
  if (!mayEnter(me, "events")) return failed("Only a domain's lead and the core team can add events.");
  const core = atLeast(me.access, "core"), publish = text(data, "then") === "publish";
  if (!core && !me.domain) return failed("You don't have a domain yet, so there's nowhere to put this event. Ask the president to set yours.", values);
  const { errors, slug, sheet, row, schedule } = readEvent(data);
  if (Object.keys(errors).length) return failed("Not saved yet. Check the fields marked in red.", values, errors);

  let id: string;
  try {
    const made = await asMe(async (tx) => (await albumHas(tx, slug)) ? [] : tx<{ id: string }[]>`
      insert into events ${tx({ ...row, slug, sheet_id: sheet, domain: core ? text(data, "domain") || null : me.domain, state: publish ? "published" : "draft", schedule: tx.json(schedule) })} returning id`);
    if (!made.length) return failed(...addressTaken(values));
    [{ id }] = made;
  } catch (error) {
    return saveError(error, values);
  }
  if (publish) siteChanged();
  revalidatePath("/dashboard", "layout");
  redirect(home(id));
}

export async function updateEvent(_: ActionState, data: FormData): Promise<ActionState> {
  const values = typed(data), id = text(data, "id");
  const [me, old] = await Promise.all([getMe(), loadEvent(id)]);
  if (!me || !old) return refused(values);
  const { errors, slug, sheet, row, schedule } = readEvent(data);
  // People have the old address by now, so it stays whatever the form says.
  if (old.state !== "draft") delete errors.slug;
  if (Object.keys(errors).length) return failed("Not saved yet. Check the fields marked in red.", values, errors);

  let going = 0, booked = 0, oldSheet: string | null = null, seen = "";
  try {
    const saved = await asMe(async (tx) => {
      // Locked first, so nobody saves between the look and the update.
      await tx`select id from events where id = ${id} for update`;
      const look = () => tx<{ seen: string; oldSheet: string | null }[]>`select ${eventSeen(tx)} as seen, app.event_sheet(e.id) as "oldSheet" from events e where e.id = ${id}`;
      const [now] = await look();
      if (now?.seen !== text(data, "seen")) return "changed";
      ({ oldSheet } = now);
      if (old.state === "draft" && (await albumHas(tx, slug))) return "album";
      const rows = await tx`update events set ${tx({
        ...row, sheet_id: sheet, schedule: tx.json(schedule),
        ...(old.state === "draft" && { slug }),
        ...(atLeast(me.access, "core") && { domain: text(data, "domain") || null }),
      })} where id = ${id} and state = ${old.state} returning id`;
      [{ going, booked }] = await tx<{ going: number; booked: number }[]>`
        select count(*) filter (where status = 'going')::int as going, count(*) filter (where status <> 'cancelled' and email is not null)::int as booked from rsvps where event_id = ${id}`;
      [{ seen }] = await look();
      return rows.length ? "saved" : "moved";
    });
    if (saved === "changed") return failed("Not saved. Somebody else changed this event while you were typing. Copy your words, reload the page and put them in again.", values);
    if (saved === "album") return failed(...addressTaken(values));
    if (saved === "moved") return failed("Not saved. Someone published or cancelled this event while you were typing. Reload the page and try again.", values);
  } catch (error) {
    return saveError(error, values);
  }
  // The same test as the trigger that queues the mail (app.event_moved).
  const place = (venue: string | null) => (venue ?? "").trim().toLowerCase();
  const moved = old.state === "published" && booked > 0 && Date.parse(row.ends_at) > Date.now() && (Date.parse(row.starts_at) !== old.startsAt.getTime() || place(row.venue) !== place(old.venue));
  const news = moved ? ` ${await whoHears("event_moved", booked, "the new time or place")}` : "";
  if (old.state !== "draft") {
    siteChanged();
    // More seats may have let people in from the waitlist, and the Sheet should know.
    afterwards(id);
  }
  // Nobody would clear the names out of the old Sheet later, because the site forgets its address here.
  const left = old.state !== "draft" && oldSheet && oldSheet !== sheet && wired.sheets() ? oldSheet : null;
  if (left) after(() => emptySheet(id, left));
  revalidatePath("/dashboard", "layout");
  if (row.seats !== null && row.seats < going) return ok(`Saved. ${people(going)} already have a seat and keep it, so the event is ${going - row.seats} over. New RSVPs join the waitlist until it drops below ${row.seats}.${news}`, { seen });
  if (left) return ok("Saved. We're emptying the old Sheet now. Look at it in a minute, and delete it yourself if it still has names in it." + news, { seen });
  return ok(old.state === "draft" ? "Draft saved." : `Saved, and the site shows it now.${news}`, { seen });
}
/** What really happens to the mails just queued: a day's mail can be smaller than a full hall. Call it before they start leaving or after, the sum is the same. */
async function whoHears(kind: "event_cancelled" | "event_moved", mails: number, about: string) {
  if (!wired.mailsPeople()) return `The site doesn't mail students, so tell ${people(mails)} about ${about} yourself. Their addresses are on the event's page.`;
  const late = Math.min(mails, Math.max(0, -(await mailRoom(kind).catch(() => 0))));
  if (!late) return `${people(mails)} will get a mail about ${about}.`;
  return `${mails > late ? `${people(mails - late)} get a mail about ${about} today. ` : ""}Today's mail is used up, so ${mails > late ? "the other " : ""}${people(late)} won't get theirs before tomorrow. If that's too late, write to them yourself: ${kind === "event_cancelled" ? "their addresses are on the event's page" : "the list you can download has everyone's address"}.`;
}

/** A copy as a draft, with every time moved by the same number of days. Nobody's RSVP comes along, and neither does the Sheet. */
export async function copyEvent(_: ActionState, data: FormData): Promise<ActionState> {
  const values = typed(data);
  const [me, old] = await Promise.all([getMe(), loadEvent(text(data, "id"))]);
  if (!me) return failed(SIGNED_OUT, values);
  if (!mayEnter(me, "events") || !old) return failed("You can't copy this event, or it's gone.", values);
  const title = text(data, "title"), day = text(data, "day"), slug = slugFrom(title);
  const errors: Record<string, string> = {};
  if (!title) errors.title = "Give the new one a name.";
  else if (title.length > 100) errors.title = "Keep it under 100 characters.";
  else if (slug.length < 2) errors.title = "Use at least two letters or numbers, so it can have an address.";
  const first = Date.parse(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(day) || Number.isNaN(first)) errors.day = "Pick the new first day.";
  if (Object.keys(errors).length) return failed("Not copied yet. Check the fields marked in red.", values, errors);

  const core = atLeast(me.access, "core"), IST = 5.5 * 36e5, DAY = 864e5;
  if (!core && !me.domain) return failed("You don't have a domain yet, so there's nowhere to put the copy. Ask the president to set yours.", values);
  const shift = first - Math.floor((old.startsAt.getTime() + IST) / DAY) * DAY;
  const moved = (at: Date | string) => new Date(new Date(at).getTime() + shift);
  const local = (at: string) => `${new Date(moved(at).getTime() + IST).toISOString().slice(0, 16)}:00+05:30`;
  let id: string;
  try {
    id = await asMe(async (tx) => {
      const make = (address: string) => tx<{ id: string }[]>`insert into events ${tx({
        slug: address, title, kind: old.kind, domain: core ? old.domain : me.domain,
        starts_at: moved(old.startsAt), ends_at: moved(old.endsAt), rsvp_closes_at: old.rsvpClosesAt && moved(old.rsvpClosesAt), precision: old.precision === "year" ? "day" : old.precision,
        venue: old.venue, summary: old.summary, details: old.details, bring: old.bring, schedule: tx.json(old.schedule.map((s) => ({ ...s, at: local(s.at) }))),
        seats: old.seats, state: "draft",
      })} on conflict (slug) do nothing returning id`;
      // The same name as last time is the usual case, so the year goes on the end, then a number.
      const base = slug.slice(0, 50).replace(/-+$/, ""), year = day.slice(0, 4);
      for (const address of [slug, `${base}-${year}`, ...Array.from({ length: 8 }, (_, i) => `${base}-${year}-${i + 2}`)]) {
        if (await albumHas(tx, address)) continue;
        const [row] = await make(address);
        if (row) return row.id;
      }
      throw Object.assign(new Error("duplicate"), { code: "23505" });
    });
  } catch (error) {
    if (reason(error) === "duplicate") return failed("Not copied. There are many events with this name already.", values, { title: "Change the name a little." });
    return failed("Not copied. Try again in a moment.", values);
  }
  revalidatePath("/dashboard", "layout");
  redirect(`${home(id)}/edit`);
}

const PRESIDENT = "Only the president switches whole-chapter events on or off.";
/** The switch turned on: everyone sees the event, and can book. The database checks that whoever pressed it may. */
export async function publishEvent(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), event = await loadEvent(id);
  if (!event) return refused();
  try {
    const rows = await asMe((tx) => tx`update events set state = 'published' where id = ${id} and state = 'draft' returning id`);
    if (!rows.length) return failed("It's already live, or it was cancelled. Reload the page.");
  } catch (error) {
    return failed(reason(error) === "president_only" ? PRESIDENT : "It didn't go live. Try again.");
  }
  siteChanged();
  revalidatePath("/dashboard", "layout");
  if (event.over) return ok("It's live, with the past events.");
  if (event.closed) return ok("It's live for everyone, but its RSVPs have already closed. To open them, change the closing time under Edit.");
  return ok("It's live. Everyone can see it, and RSVPs are open.");
}

/** The switch turned off: back to a draft, only while nobody holds a place. The lock is the one booking takes, so nobody can slip in between. */
export async function unpublishEvent(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), event = await loadEvent(id);
  if (!event) return refused();
  try {
    const result = await asMe(async (tx) => {
      const [row] = await tx`select id from events where id = ${id} and state = 'published' for update`;
      if (!row) return "gone";
      const [{ booked }] = await tx<{ booked: number }[]>`select count(*)::int as booked from rsvps where event_id = ${id} and status <> 'cancelled'`;
      if (booked) return "booked";
      await tx`update events set state = 'draft' where id = ${id}`;
      return "done";
    });
    if (result === "gone") return failed("It isn't live any more. Reload the page.");
    if (result === "booked") return failed("People have booked, so it can't be hidden any more: their passes would stop working. If it isn't happening, cancel it instead.");
  } catch (error) {
    return failed(reason(error) === "president_only" ? PRESIDENT : "It's still live. Try again.");
  }
  siteChanged();
  revalidatePath("/dashboard", "layout");
  return ok("It's hidden. Only the team sees it now.");
}

export async function cancelEvent(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), [event, userId] = await Promise.all([loadEvent(id), getUserId()]);
  if (!event || !userId) return refused();
  if (event.over) return failed("This event is already over, so there's nothing to cancel.");
  let mails: number | null;
  try {
    // System work, because nobody may write to the mail queue by hand. loadEvent() has just asked the database whether this person may.
    // One transaction, so an event can't end up cancelled with nobody told.
    mails = await asSystem(async (tx) => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId })}, true)`; // So the change history knows who did it.
      const rows = await tx`update events set state = 'cancelled' where id = ${id} and state = 'published' and ends_at > now() returning id`;
      return rows.length ? tellEveryone(tx, id) : null;
    });
  } catch {
    return failed("The event wasn't cancelled, and nobody was mailed. Try again.");
  }
  if (mails === null) return failed("This event isn't running any more. Reload the page.");
  siteChanged();
  afterwards(id);
  revalidatePath("/dashboard", "layout");
  if (!mails) return ok("Cancelled. Nobody had a seat, so there was nobody to tell.");
  return ok(`Cancelled. ${await whoHears("event_cancelled", mails, "it")}`);
}
async function tellEveryone(tx: Tx, id: string) {
  const [{ n }] = await tx<{ n: number }[]>`
    with told as (select app.queue_mail(r.email, 'event_cancelled', app.pass_facts(e, r), 'event_cancelled:' || r.id || ':' || r.code)
      from rsvps r join events e on e.id = r.event_id where e.id = ${id} and r.status in ('going', 'waitlist') and r.email is not null)
    select count(*)::int as n from told`;
  return n;
}

export async function deleteDraft(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  if (!isId(id)) return failed("That draft is already gone.");
  try {
    const rows = await asMe((tx) => tx`delete from events where id = ${id} and state = 'draft' returning id`);
    if (!rows.length) return failed("That draft can't be deleted. Either it's already gone, or it still has photos: delete those first.");
  } catch (error) {
    // 23503: something else in the database points at it.
    if ((error as { code?: string }).code === "23503") return failed("A budget, bills or certificates are filed under it, so it can't be deleted. The president or vice president can clear those first.");
    return failed("The draft wasn't deleted. Try again.");
  }
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/events?show=drafts");
}

// People on the list. Forms carry the row's id, never the pass code: whoever holds a code holds the place. --------------

async function codeOf(tx: Tx, rsvp: string) {
  const [row] = await tx<{ code: string; event: string; name: string }[]>`
    select code, event_id as event, name from rsvps where id = ${rsvp} and app.runs_event(event_id)`;
  return row;
}

export async function cancelPlace(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  if (!isId(id)) return failed("That person isn't on the list any more.");
  try {
    const row = await asMe(async (tx) => {
      const found = await codeOf(tx, id);
      if (found) await tx`select app.cancel_rsvp(${found.code})`;
      return found;
    });
    if (!row) return failed("That person isn't on your list any more. Reload the page.");
    // Their seat may have gone to someone on the waitlist, who gets a mail.
    afterwards(row.event);
    revalidatePath(home(row.event));
    return ok(`${row.name} no longer has a seat.`);
  } catch (error) {
    const why = reason(error);
    if (why === "already_checked_in") return failed("They're already checked in. Undo that first.");
    if (why === "event_closed") return failed("The event is over, so seats can't change.");
    return failed("They still have their seat. Try again.");
  }
}

/** For somebody who asks to be taken off the list and has no account to delete. The database allows only the core team. */
export async function wipePlace(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), NO = "Only the core team can remove someone's details.";
  const me = await getMe();
  if (!me || !atLeast(me.access, "core") || !isId(id)) return failed(NO);
  try {
    const [{ event }] = await asMe((tx) => tx<{ event: string | null }[]>`select app.forget_rsvp(${id}) as event`);
    if (!event) return failed("Their details are already gone. Reload the page.");
    // The Sheet loses the name too, and whoever got the seat gets a mail.
    afterwards(event);
    updateTag(tags.events);
    revalidatePath(home(event));
    return ok("Their details are gone. If someone downloaded the list, that file still has them.");
  } catch (error) {
    return failed(reason(error) === "not_allowed" ? NO : "Their details are still there. Try again.");
  }
}

export async function checkInByHand(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  if (!isId(id)) return failed("That person isn't on the list any more.");
  try {
    const answer = await asMe(async (tx) => {
      const found = await codeOf(tx, id);
      if (!found) return null;
      const [{ r }] = await tx<{ r: { result: string } }[]>`select app.check_in(${found.event}, ${found.code}) as r`;
      return { ...found, result: r.result };
    });
    if (!answer) return failed("That person isn't on your list any more. Reload the page.");
    revalidatePath(home(answer.event));
    if (answer.result === "ok") { afterwards(answer.event); return ok(`${answer.name} is checked in.`); }
    if (answer.result === "already") return ok(`${answer.name} was already checked in.`);
    return failed(`${answer.name} doesn't have a seat right now, so they aren't checked in.`);
  } catch {
    return failed("They aren't checked in. Try again.");
  }
}

export async function undoCheckIn(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id");
  if (!isId(id)) return failed("That person isn't on the list any more.");
  try {
    const row = await asMe(async (tx) => {
      const found = await codeOf(tx, id);
      if (found) await tx`select app.undo_check_in(${id})`;
      return found;
    });
    if (!row) return failed("That person isn't on your list any more. Reload the page.");
    afterwards(row.event);
    revalidatePath(home(row.event));
    return ok(`${row.name} is no longer checked in.`);
  } catch {
    return failed("They're still checked in. Try again.");
  }
}

export async function copyToSheet(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), event = await loadEvent(id);
  if (!event) return refused();
  if (!wired.sheets()) return failed("Sheets aren't switched on for this site yet, so nothing was copied.");
  const [row] = await asMe((tx) => tx<{ sheet: string | null }[]>`select app.event_sheet(${id}) as sheet`);
  if (!row?.sheet) return failed("This event has no Sheet yet. Add one under Edit.");
  // syncSheet() doesn't say how it went, so this doesn't claim it worked.
  after(() => syncSheet(id));
  return ok("Copying now. If the Sheet hasn't changed in a minute, check that it's shared with our address as an editor.");
}
