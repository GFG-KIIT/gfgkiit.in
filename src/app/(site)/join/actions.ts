"use server";
import { refresh } from "next/cache";
import { after } from "next/server";
import { inWords, isId, memberQuestions, nameOfDomain, type Question } from "@/components/join/words";
import { text } from "@/components/dash/helpers";
import { failed, ok, type ActionState } from "@/lib/action";
import { domains } from "@/lib/content";
import { reason } from "@/lib/db";
import { wired } from "@/lib/env";
import { flushMail } from "@/lib/mail";
import { asMe, drawnFor, getMe, SOMEONE_ELSE } from "@/lib/session";

/** Checks the answers against the questions. Errors sit under the field they belong to. */
function read(data: FormData, questions: Question[], domain: string) {
  const errors: Record<string, string> = {}, answers: Record<string, string> = {};
  if (!domain) errors.domain = "Pick a domain first.";
  for (const q of questions) {
    // Browsers send line breaks as two characters, but the counter beside the field counts one.
    const answer = text(data, `a-${q.id}`).replace(/\r\n/g, "\n");
    answers[q.id] = answer;
    if (q.required && !answer) errors[`a-${q.id}`] = "This one needs an answer.";
    else if (answer.length > q.max) errors[`a-${q.id}`] = `That’s ${answer.length - q.max} characters too long. The limit is ${q.max}.`;
  }
  return { errors, answers };
}

/** Asks to be a member, or changes that while nobody has decided. */
export async function askToJoin(_: ActionState, data: FormData): Promise<ActionState> {
  if (!wired.database()) return failed("Applications aren’t connected on this copy of the site, so nothing was sent.");
  const me = await getMe();
  if (me && !drawnFor(me, data)) return failed(SOMEONE_ELSE);
  const domain = text(data, "domain");
  const { errors, answers } = read(data, memberQuestions, domain);
  if (domain && !domains.some((d) => d.slug === domain)) errors.domain = "Pick a domain from the list.";
  if (Object.keys(errors).length) return failed("Not sent yet. Check what’s marked in red.", {}, errors);
  try {
    await asMe((tx) => tx`select app.ask_to_join(${domain}, ${answers.why}, ${answers.made})`);
  } catch (error) {
    return failed(inWords(reason(error), "That didn’t go through, and nothing was sent. What you typed is still here, so try again."));
  }
  refresh();
  return ok("Sent.");
}
export async function stopAsking(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe();
  if (me && !drawnFor(me, data)) return failed(SOMEONE_ELSE);
  try {
    await asMe((tx) => tx`select app.stop_asking()`);
  } catch (error) {
    return failed(inWords(reason(error), "That didn’t save, so your application is still in. Try again."));
  }
  refresh();
  return ok("You’ve taken it back.");
}

/** Sends an application to a drive, or changes one while the drive is open. */
export async function apply(_: ActionState, data: FormData): Promise<ActionState> {
  if (!wired.database()) return failed("Applications aren’t connected on this copy of the site, so nothing was sent.");
  const me = await getMe();
  if (me && !drawnFor(me, data)) return failed(SOMEONE_ELSE);
  const slug = text(data, "drive"), domain = text(data, "domain");
  try {
    const result = await asMe(async (tx): Promise<ActionState> => {
      const [drive] = await tx<{ id: string; questions: Question[] }[]>`select id, questions from drives where slug = ${slug} and state = 'open'`;
      if (!drive) return failed(inWords("drive_closed", ""));
      const { errors, answers } = read(data, drive.questions, domain);
      if (Object.keys(errors).length) return failed("Not sent yet. Check what’s marked in red.", {}, errors);
      await tx`select app.apply(${drive.id}, ${domain}, ${tx.json(answers)})`;
      return ok(`Saved. You’re applying for ${nameOfDomain(domain)}.`);
    });
    if (result.status === "ok") {
      after(() => flushMail().catch(() => {}));
      refresh();
    }
    return result;
  } catch (error) {
    return failed(inWords(reason(error), "That didn’t go through, and nothing was sent. What you typed is still here, so try again."));
  }
}

export async function takeSlot(_: ActionState, data: FormData): Promise<ActionState> {
  const application = text(data, "application"), slot = text(data, "slot");
  if (!isId(slot)) return failed("Pick a time first.");
  if (!isId(application)) return failed(inWords("not_allowed", ""));
  try {
    await asMe(async (tx) => {
      const [now] = await tx`select 1 from applications a join slots s on s.id = a.slot_id where a.id = ${application} and a.person_id = app.me() and s.starts_at <= now()`;
      if (now) throw Object.assign(new Error("slot_started"), { code: "P0001" });
      await tx`select app.take_slot(${application}, ${slot})`;
    });
  } catch (error) {
    refresh(); // The list of free times is out of date.
    return failed(inWords(reason(error), "That time wasn’t saved. Try again."));
  }
  refresh();
  return ok("That time is yours.");
}

export async function withdraw(_: ActionState, data: FormData): Promise<ActionState> {
  const application = text(data, "application");
  if (!isId(application)) return failed(inWords("not_allowed", ""));
  try {
    await asMe((tx) => tx`select app.withdraw(${application})`);
  } catch (error) {
    return failed(inWords(reason(error), "You’re still in: the withdrawal didn’t save. Try again."));
  }
  refresh();
  return ok("You’ve withdrawn.");
}
