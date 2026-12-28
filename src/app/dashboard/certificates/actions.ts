"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { kinds, type Kind } from "@/components/certificates/words";
import { text } from "@/components/dash/helpers";
import { atLeast, mayEnter } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { asSystem, reason } from "@/lib/db";
import { wired } from "@/lib/env";
import { flushMail } from "@/lib/mail";
import { queueMail } from "@/lib/mail-queue";
import { asMe, getMe } from "@/lib/session";

const isId = (value: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const notYours = "You can only do that for events you run.";
const lead = async () => { const me = await getMe(); return me && mayEnter(me, "certificates") ? me : null; };
const refresh = () => revalidatePath("/dashboard/certificates", "layout");
/** After the answer has gone out, so slow mail can't hold up or fail the action. */
const sendSoon = () => after(() => flushMail().catch(() => {}));

export async function issueAll(_: ActionState, data: FormData): Promise<ActionState> {
  const event = text(data, "event");
  if (!(await lead()) || !isId(event)) return failed(notYours);
  let made: number;
  try {
    [{ made }] = await asMe((tx) => tx<{ made: number }[]>`select app.issue_attendance(${event}) as made`);
  } catch (error) {
    const why = reason(error);
    return failed(why === "not_allowed" ? notYours : why === "not_over_yet" ? "The event isn't over yet. Come back when it is." : "No certificates were made. Try again.");
  }
  refresh();
  if (!made) return ok("Everyone who was checked in already has one.");
  sendSoon();
  return ok(`${made} ${made === 1 ? "certificate" : "certificates"} made. ${wired.mailsPeople() ? "The links are going out by mail." : "Everyone finds theirs under My pass. To send the links, download them from this page."}`);
}

export async function addCertificate(_: ActionState, data: FormData): Promise<ActionState> {
  const event = text(data, "event");
  if (!(await lead()) || !isId(event)) return failed(notYours);
  const values = { kind: text(data, "kind"), rsvp: text(data, "rsvp"), name: text(data, "name").replace(/\s+/g, " "), detail: text(data, "detail") };
  const errors: Record<string, string> = {};
  if (values.kind === "attended" || !kinds.includes(values.kind as Kind)) errors.kind = "Say what they did.";
  if (!values.name && !values.rsvp) errors.name = "Type their name, or pick their RSVP.";
  if (values.name.length > 80) errors.name = "Keep the name under 80 letters.";
  if (values.kind === "won" && !values.detail) errors.detail = "Say what they won, such as First place.";
  if (values.detail.length > 80) errors.detail = "Keep it under 80 letters.";
  if (values.rsvp && !isId(values.rsvp)) errors.rsvp = "Pick someone from the list.";
  if (Object.keys(errors).length) return failed("Not made yet. Check the fields marked in red.", values, errors);

  let made: { id: string; name: string; linked: boolean };
  try {
    const row = await asMe(async (tx) => {
      const [open] = await tx`select 1 from events where id = ${event} and state = 'published' and ends_at <= now() and app.runs_event(id)`;
      if (!open) return "event" as const;
      // The RSVP has to be for this very event, or the certificate would land on a stranger's account.
      const [rsvp] = values.rsvp ? await tx<{ id: string; person_id: string | null; name: string }[]>`select id, person_id, name from rsvps where id = ${values.rsvp} and event_id = ${event} and status = 'going' and email is not null` : [];
      if (values.rsvp && !rsvp) return "rsvp" as const;
      const [c] = await tx<{ id: string; name: string }[]>`
        insert into certificates (event_id, rsvp_id, person_id, name, kind, detail, issued_by)
        values (${event}, ${rsvp?.id ?? null}, ${rsvp?.person_id ?? null}, ${values.name || rsvp.name}, ${values.kind}, ${values.detail || null}, app.me()) returning id, name`;
      return { ...c, linked: Boolean(rsvp) };
    });
    if (row === "event") return failed("That event isn't over yet, or you don't run it.", values);
    if (row === "rsvp") return failed("Not made yet.", values, { rsvp: "That RSVP is gone. Reload the page and pick again." });
    made = row;
  } catch (error) {
    const why = reason(error);
    if (why === "duplicate") return failed("Not made: they already have that kind of certificate for this event. Fix its wording on the list instead.", values);
    return failed(why === "not_allowed" ? notYours : "The certificate wasn't made. Try again.", values);
  }
  refresh();
  if (!made.linked) return ok(`Made for ${made.name}. We have no address for them, so send them the link yourself.`);
  try {
    // asSystem: only the system may read the address and queue mail. The database let this person make the certificate a moment ago.
    await asSystem(async (tx) => {
      const [to] = await tx<{ email: string; name: string; title: string; code: string }[]>`
        select r.email, c.name, e.title, c.code from certificates c join rsvps r on r.id = c.rsvp_id join events e on e.id = c.event_id where c.id = ${made.id} and r.email is not null`;
      if (to) await queueMail(tx, to.email, "certificate", { name: to.name, title: to.title, code: to.code }, `certificate:${made.id}`);
    });
  } catch {
    return ok(`Made for ${made.name}, but the mail couldn't be queued. Send them the link yourself.`);
  }
  sendSoon();
  return ok(`Made for ${made.name}. ${wired.mailsPeople() ? "The link is going out by mail." : "The site doesn't mail students, so send them the link yourself."}`);
}

export async function fixWording(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), name = text(data, "name").replace(/\s+/g, " "), detail = text(data, "detail");
  if (!(await lead()) || !isId(id)) return failed(notYours);
  const errors: Record<string, string> = {};
  if (!name) errors.name = "A certificate needs a name.";
  if (name.length > 80) errors.name = "Keep the name under 80 letters.";
  if (detail.length > 80) errors.detail = "Keep it under 80 letters.";
  if (Object.keys(errors).length) return failed("Not changed yet.", { name, detail }, errors);
  try {
    const [row] = await asMe((tx) => tx<{ missing: boolean }[]>`
      with was as (select id, kind = 'won' and ${detail} = '' as missing from certificates where id = ${id}),
      done as (update certificates c set name = ${name}, detail = case when c.kind = 'attended' then c.detail else ${detail || null} end from was where c.id = was.id and not was.missing returning c.id)
      select was.missing from was where was.missing or exists (select from done)`);
    if (!row) return failed(notYours);
    if (row.missing) return failed("Not changed yet.", { name, detail }, { detail: "Say what they won, such as First place." });
  } catch {
    return failed("That didn't save. Try again.", { name, detail });
  }
  refresh();
  return ok(`Changed. It now says ${name}.`);
}

/** For somebody who wants their name gone. The database allows only the core team. */
export async function deleteCertificate(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), NO = "Only the core team can delete certificates.";
  const me = await lead();
  if (!me || !atLeast(me.access, "core") || !isId(id)) return failed(NO);
  try {
    const [{ gone }] = await asMe((tx) => tx<{ gone: boolean }[]>`select app.delete_certificate(${id}) as gone`);
    if (!gone) return failed("That certificate is already gone.");
  } catch (error) {
    return failed(reason(error) === "not_allowed" ? NO : "The certificate is still there. Try again.");
  }
  refresh();
  return ok("Certificate deleted. Its link finds nothing now.");
}

/** Taking one back, or giving it back. The link keeps working either way and says which. */
export async function setRevoked(_: ActionState, data: FormData): Promise<ActionState> {
  const id = text(data, "id"), revoke = text(data, "to") === "revoked";
  if (!(await lead()) || !isId(id)) return failed(notYours);
  try {
    const [row] = await asMe((tx) => tx<{ name: string }[]>`update certificates set revoked_at = case when ${revoke} then coalesce(revoked_at, now()) end where id = ${id} returning name`);
    if (!row) return failed(notYours);
    refresh();
    return ok(revoke ? `Taken back. ${row.name}'s link now says so.` : `${row.name}'s certificate counts again.`);
  } catch {
    return failed("That didn't save. Try again.");
  }
}
