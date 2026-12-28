"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { leave } from "@/app/auth/enter";
import { afterwards } from "@/components/pass/after";
import { isFixed, onWall, readProfile } from "@/lib/account";
import { failed, ok, type ActionState } from "@/lib/action";
import { domains, site } from "@/lib/content";
import { asSystem, reason } from "@/lib/db";
import { asMe, drawnFor, getMe, getUserId, SOMEONE_ELSE } from "@/lib/session";
import { syncSheet } from "@/lib/sheets";
import { removeFile } from "@/lib/storage";
import { tags } from "@/lib/tags";

const signedOut = "You’ve been signed out. Sign in again, then save.";

export async function saveProfile(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me) return failed(signedOut);
  if (!drawnFor(me, data)) return failed(SOMEONE_ELSE);
  if (me.status === "new") return failed("Finish the welcome page first.");
  const fixed = isFixed(me);
  // What the database would refuse is put back to what it was, so a form that says otherwise changes nothing.
  if (fixed) { data.set("name", me.name); data.set("domain", me.domain ?? ""); }
  const { profile, errors, values } = readProfile(data, domains.map((d) => d.slug));
  if (fixed) { delete errors.name; delete errors.domain; Object.assign(profile, { name: me.name, domain: me.domain }); }
  if (Object.keys(errors).length) return failed("Not saved yet. Fix the parts in red.", values, errors);
  try {
    // Nobody sees a domain or links before someone is a member, so they aren't asked for and aren't kept.
    const rows = await asMe((tx) => tx`update people set ${tx(onWall(me) ? profile : { name: profile.name, year: profile.year })} where id = app.me() returning id`);
    if (!rows.length) return failed(signedOut, values);
  } catch (error) {
    return failed(/_is_fixed$/.test(reason(error)) ? "You were approved a moment ago, so your name and domain are fixed. Reload the page to see it." : "That didn’t save. Try again.", values);
  }
  if (me.status === "approved") updateTag(tags.people);
  refresh();
  return ok(me.status === "approved" ? "Saved. The members wall has it too." : "Saved.");
}

export async function deleteAccount(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe(), userId = await getUserId();
  if (!me || !userId) return failed("You’ve been signed out, so nothing was deleted.");
  if (!drawnFor(me, data)) return failed(SOMEONE_ELSE);
  let sheets: { id: string }[] = [];
  try {
    // asSystem: nobody has the right to delete people. getMe() proved who is asking, and only their own id is used.
    await asSystem(async (tx) => {
      sheets = await tx<{ id: string }[]>`select id from events where sheet_id is not null and id in (select event_id from rsvps where person_id = ${me.personId})`;
      await tx`select app.forget_person(${me.personId})`;
      await tx`delete from auth.users where id = ${userId}`;
    });
  } catch (error) {
    return failed(reason(error) === "last_president"
      ? "You’re the only president, and without one nobody could run this site. Hand over to someone first, then delete your account."
      : `Nothing was deleted, because something broke on our side. Try again, or write to ${site.email}.`);
  }
  // The person is gone already. A photo that won't delete mustn't look like a failed deletion.
  if (me.avatar) await removeFile("avatars", me.avatar).catch(() => console.error("an avatar was left behind after a deleted account"));
  updateTag(tags.people);
  updateTag(tags.events); // Their seats are free again.
  // Their name leaves the Sheets as well, and whoever got their seat gets a mail.
  afterwards();
  after(async () => { for (const { id } of sheets) await syncSheet(id); });
  await leave();
  redirect("/sign-in?problem=deleted");
}
