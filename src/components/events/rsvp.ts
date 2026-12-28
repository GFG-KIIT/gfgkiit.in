"use server";

import { refresh } from "next/cache";
import { afterwards } from "@/components/pass/after";
import { getLiveEvent, getMyPlace } from "@/components/pass/live";
import { getEvent } from "@/lib/content-db";
import { reason } from "@/lib/db";
import { wired } from "@/lib/env";
import { check, type FormState, looksLikeBot } from "@/lib/forms";
import { allow, MINUTE } from "@/lib/rate";
import { asMe, drawnFor, getMe, SOMEONE_ELSE } from "@/lib/session";
import { knownYear, teamOptions, years } from "./options";
import { needsTeam } from "./time";

const BROKE = "Something broke on our side, and your seat isn't saved. Try once more.";
const why: Record<string, string> = {
  event_closed: "RSVPs for this closed while you were typing, so your seat isn't saved.",
  not_kiit: "RSVPs are for KIIT students, and your account doesn't have a KIIT address. Your seat isn't saved.",
  sign_in_needed: "You're not signed in any more, so your seat isn't saved. Sign in and send it again.",
};

/** Only for someone signed in, and only KIIT addresses get an account. The event comes from a hidden field, and a request can say anything, so everything is checked again here and once more in the database. */
export async function rsvp(_: FormState, data: FormData): Promise<FormState> {
  const slug = String(data.get("event"));
  if (!wired.database()) return demo(slug, data);
  let values: FormState["values"] = {};
  const no = (form: string): FormState => ({ status: "failed", errors: { form }, values });
  try {
    const [event, me] = await Promise.all([getLiveEvent(slug), getMe()]);
    // The page this came from is out of date, so it's drawn again along with the sentence.
    if (!me) { refresh(); return no(why.sign_in_needed); }
    // Not drawn again here, or a second press would book it for the wrong person after all.
    if (!drawnFor(me, data)) return no(SOMEONE_ELSE);
    const team = event && needsTeam(event.kind);
    const answer = check(data, {
      branch: { label: "Your branch", required: true, max: 60 },
      year: { label: "Your year", max: 20, oneOf: years },
      ...(team && { team: { label: "Your team", required: true, max: 40, oneOf: teamOptions } }),
    });
    values = answer.values;
    if (!event || event.state !== "published" || event.closed) { refresh(); return no(why.event_closed); }

    const { year, lastYear } = await getMyPlace(event.id), known = knownYear(me.status, year, lastYear);
    if (known) { values.year = known; delete answer.errors.year; }
    else if (!values.year) answer.errors.year = "Your year is missing.";
    if (Object.keys(answer.errors).length) return { status: "invalid", errors: answer.errors, values };
    // Leaving and joining again sends a mail each time.
    if (!(await allow("rsvp-person", me.personId, 12, 10 * MINUTE))) return no("That's a lot of changes in ten minutes, so this one wasn't saved. Take a break and try again.");
    await asMe((tx) => tx`select id from app.book(${event.id}, ${values.branch}, ${values.year}, ${values.team ?? null})`);
    afterwards(event.id);
    refresh();
    return { status: "saved", errors: {}, values };
  } catch (error) {
    const word = reason(error);
    if (why[word]) refresh();
    else console.error("rsvp: could not book");
    return no(why[word] ?? BROKE);
  }
}

/** No database: check what was typed, keep nothing, and say so. */
async function demo(slug: string, data: FormData): Promise<FormState> {
  const event = await getEvent(slug);
  const { errors, values } = check(data, {
    name: { label: "Your name", required: true, max: 80, person: true },
    email: { label: "Your KIIT email", required: true, max: 120, email: true },
    year: { label: "Your year", required: true, max: 20, oneOf: years },
    branch: { label: "Your branch", required: true, max: 60 },
    ...(event && needsTeam(event.kind) && { team: { label: "Your team", required: true, max: 40, oneOf: teamOptions } }),
  });
  if (!event || Date.parse(event.endsAt) <= Date.now()) return { status: "failed", errors: { form: "This event is over, so there's nothing left to book." }, values };
  if (values.email && !errors.email && !/@([\w-]+\.)?kiit\.ac\.in$/i.test(values.email)) errors.email = "Use your KIIT address, the one ending in kiit.ac.in.";
  if (Object.keys(errors).length) return { status: "invalid", errors, values };
  if (looksLikeBot(data)) return { status: "failed", errors: { form: "That was suspiciously fast. Give it a second and send it again." }, values };
  return { status: "demo", errors: {}, values };
}
