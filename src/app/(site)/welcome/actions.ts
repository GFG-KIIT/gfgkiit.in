"use server";

import { refresh } from "next/cache";
import { readProfile } from "@/lib/account";
import { failed, ok, type ActionState } from "@/lib/action";
import { asMe, drawnFor, getMe, SOMEONE_ELSE } from "@/lib/session";

export async function saveWelcome(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me) return failed("You’ve been signed out. Open the sign-in page in another tab, then press this again.");
  if (!drawnFor(me, data)) return failed(SOMEONE_ELSE);
  const { profile, errors, values } = readProfile(data, []);
  if (Object.keys(errors).length) return failed("Not saved yet. Fix the parts in red.", values, errors);
  try {
    // Someone already past this step keeps what they have: /me is where it changes.
    await asMe((tx) => tx`update people set ${tx({ name: profile.name, year: profile.year, status: "student" })} where id = app.me() and status = 'new'`);
  } catch {
    return failed("That didn’t save. Your answers are still here, so try again.", values);
  }
  refresh();
  return ok("Saved.");
}
