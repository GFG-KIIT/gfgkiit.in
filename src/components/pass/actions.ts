"use server";

import { refresh } from "next/cache";
import { type ActionState, failed, ok } from "@/lib/action";
import { reason } from "@/lib/db";
import { asMe } from "@/lib/session";
import { afterwards } from "./after";
import { looksLikeCode } from "./live";

const cantLeave: Record<string, string> = {
  unknown_pass: "This pass doesn't work any more. Open the newest one from your mail.",
  event_closed: "This event is over, so there's no line to leave.",
  already_checked_in: "You're already checked in.",
  sign_in_needed: "You've been signed out. Sign in to leave the waitlist.",
  seat_is_final: "You've just moved up, so you have a seat now. Reload the page to see your pass.",
  not_allowed: "Only the person this belongs to can leave the waitlist.",
};

/** For the waitlist only. The database refuses to take a seat back from the person who has it. */
export async function leaveLine(_: ActionState, data: FormData): Promise<ActionState> {
  const code = String(data.get("code"));
  if (!looksLikeCode(code)) return failed(cantLeave.unknown_pass);
  let eventId: string;
  try {
    [{ eventId }] = await asMe((tx) => tx<{ eventId: string }[]>`select event_id as "eventId" from app.cancel_rsvp(${code})`);
  } catch (error) {
    return failed(cantLeave[reason(error)] ?? "Something broke on our side, and you're still in the line. Try once more.");
  }
  afterwards(eventId);
  refresh();
  return ok("You're off the waitlist.");
}

const atTheDoor: Record<string, string> = {
  waitlist: "They're on the waitlist, so there's no seat for them yet.",
  cancelled: "This RSVP was cancelled.",
  unknown: "Nobody has this pass.",
  wrong_event: "This pass is for another event.",
};

/** The database checks that this person runs the event. */
export async function checkInPass(_: ActionState, data: FormData): Promise<ActionState> {
  const code = String(data.get("code"));
  if (!looksLikeCode(code)) return failed(atTheDoor.unknown);
  try {
    const done = await asMe(async (tx) => {
      const [rsvp] = await tx<{ eventId: string }[]>`select event_id as "eventId" from rsvps where code = ${code}`;
      if (!rsvp) return null;
      const [{ answer }] = await tx<{ answer: { result: string } }[]>`select app.check_in(${rsvp.eventId}, ${code}) as answer`;
      return { ...rsvp, result: answer.result };
    });
    if (!done) return failed("You can't check people in for this event.");
    if (done.result !== "ok" && done.result !== "already") return failed(atTheDoor[done.result] ?? "That didn't work. Try once more.");
    afterwards(done.eventId);
    refresh();
    return ok(done.result === "ok" ? "Checked in." : "They were already checked in.");
  } catch (error) {
    const why = reason(error);
    return failed(why === "sign_in_needed" ? "You've been signed out. Sign in and open this pass again." : why === "not_allowed" ? "You can't check people in for this event." : "That didn't reach the database. Try once more.");
  }
}
