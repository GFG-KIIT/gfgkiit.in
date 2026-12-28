"use server";

import { findTopic, MESSAGE_MAX, topics } from "@/components/contact/topics";
import { afterwards } from "@/components/pass/after";
import { site } from "@/lib/content";
import { asSystem } from "@/lib/db";
import { wired } from "@/lib/env";
import { check, type FormState, looksLikeBot } from "@/lib/forms";
import { queueMail } from "@/lib/mail-queue";
import { allow, DAY, HOUR, inboxOf, visitorIp } from "@/lib/rate";
import { botCheckProblem } from "@/lib/turnstile";

export async function sendMessage(_last: FormState, data: FormData): Promise<FormState> {
  const topic = findTopic(String(data.get("about")));
  const extra = topic?.extra;
  const { errors, values } = check(data, {
    about: { label: "What it’s about", required: true, max: 40, oneOf: topics.map((t) => t.slug) },
    name: { label: "Your name", required: true, max: 80, person: true },
    email: { label: "Your email", required: true, max: 160, email: true },
    ...(extra && { [extra.name]: { label: extra.label, max: extra.max } }),
    message: { label: "Your message", required: true, max: MESSAGE_MAX },
  });
  if (errors.about) errors.about = "Pick one, so it reaches the right person.";
  if (!topic || Object.keys(errors).length) return { status: "invalid", errors, values };
  const no = (form: string): FormState => ({ status: "failed", errors: { form }, values });
  if (looksLikeBot(data)) return no("That was suspiciously fast, so it wasn’t sent. Give it a second and try again.");
  if (!wired.database()) return { status: "demo", errors, values };

  const problem = await botCheckProblem(data);
  if (problem) return no(problem);
  try {
    const ip = await visitorIp();
    // The whole campus can share one address, so this is loose.
    if (!(await allow("contact", ip, 20, HOUR))) return no("A lot of messages came from your network in the last hour, so this one wasn’t sent.");
    // Anyone can type anyone's address here. So a thank-you goes out once a day per address, a few per network, and never eats the day's mail.
    const thank = wired.mailsPeople() && (await allow("thanks-ip", ip, 5, DAY)) && (await allow("thanks-to", inboxOf(values.email), 1, DAY)) && (await allow("thanks", "all", 60, DAY));
    // The team's mail comes out of the same day's mail. Past this many they hear once that there's more, and read the rest in the inbox.
    const tell = (await allow("team-mail", "all", 40, DAY)) ? "each" : (await allow("team-mail-more", "all", 1, DAY)) ? "more" : null;
    const { name, email, message: body } = values;
    const more = (extra && values[extra.name]) || null;
    // asSystem: strangers write to us, and nobody signed in is allowed to add a message for them.
    await asSystem(async (tx) => {
      // A double click, or a retry after a dropped connection, is the same message. The lock makes twins queue up.
      await tx`select pg_advisory_xact_lock(hashtext(${email + body}))`;
      const [fresh] = await tx`
        insert into messages (topic, name, email, extra_label, extra, body)
        select ${topic.slug}, ${name}, ${email}, ${more && extra!.label}, ${more}, ${body}
        where not exists (select from messages where email = ${email} and body = ${body} and created_at > now() - interval '10 minutes')
        returning id`;
      if (!fresh) return;
      // Who gets it is looked up when it leaves (MAIL_TEAM may be a long list), so this address only fills the column.
      if (tell === "more") await queueMail(tx, site.email, "contact_team_more", {}, `contact:${fresh.id}`);
      if (tell === "each") await queueMail(tx, site.email, "contact_team", { topic: topic.label, name, email, ...(more && { extraLabel: extra!.label, extra: more }), body }, `contact:${fresh.id}`);
      if (thank) await queueMail(tx, email, "contact_thanks", { name, topic: topic.label }, `thanks:${fresh.id}`);
    });
  } catch {
    console.error("contact: a message could not be saved");
    return no("Something broke on our side, and your message wasn’t saved.");
  }
  afterwards();
  return { status: "saved", errors, values };
}
