import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { site } from "../content";
import { wired } from "../env";
import { outside } from "./outside";
import { escape, toHtml, toText } from "./render";
import type { Mail } from "./words";

/**
 * sent     Brevo said yes
 * unsure   it went out of the door and no answer came back. It may well have arrived, so it is never sent again
 * retry    Brevo said no to this mail
 * stop     Brevo is saying no to everything (key, credit, too fast) or can't be reached. Not this mail's fault
 */
export type Outcome = { result: "sent" | "unsure" | "retry" | "stop"; /** A short code. Never an address or a server's own words, which may hold one. */ code: string | null };

const real = "https://api.brevo.com/v3";
const brevo = () => outside(real, "FAKE_BREVO");
const toDisk = () => wired.local() && brevo() === real;
export const canSend = () => wired.local() || wired.mail();

/** "GFG KIIT <hello@example.org>", or only the address. */
function sender() {
  const [, name, email] = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(process.env.MAIL_FROM ?? "") ?? [];
  return { name: name || site.name, email: (email ?? process.env.MAIL_FROM ?? "").trim() };
}
/** MAIL_TEAM may hold several addresses with commas between them. */
export const teamAddress = () => process.env.MAIL_TEAM?.trim() || site.email;

/** On your own computer mail becomes a file, so you can look at it and nobody gets a test. */
async function drop(id: string, to: string, mail: Mail): Promise<Outcome> {
  const folder = join(process.cwd(), ".local-files", "mail");
  await mkdir(folder, { recursive: true });
  const head = `To: ${to}\nReply-To: ${mail.replyTo ?? site.email}\nSubject: ${mail.subject}\n${mail.attach ? `Attached: ${mail.attach.name}\n` : ""}`;
  await writeFile(join(folder, `${id}.html`), toHtml(mail).replace("<head>", `<head><!--\n${escape(head)}-->`));
  await writeFile(join(folder, `${id}.txt`), `${head}\n${toText(mail)}`);
  if (mail.attach) await writeFile(join(folder, `${id}.ics`), mail.attach.body);
  return { result: "sent", code: null };
}

const neverLeft = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH", "UND_ERR_CONNECT_TIMEOUT"]);
export async function send(id: string, to: string, mail: Mail): Promise<Outcome> {
  if (toDisk()) return drop(id, to, mail);
  let response: Response;
  try {
    response = await fetch(`${brevo()}/smtp/email`, {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12_000),
      headers: { "api-key": process.env.BREVO_API_KEY ?? "", "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: sender(), to: to.split(",").map((email) => ({ email: email.trim() })), replyTo: { email: mail.replyTo ?? site.email },
        subject: mail.subject, htmlContent: toHtml(mail), textContent: toText(mail),
        ...(mail.attach ? { attachment: [{ name: mail.attach.name, content: Buffer.from(mail.attach.body).toString("base64") }] } : {}),
      }),
    });
  } catch (e) {
    const code = (e as { cause?: { code?: string } })?.cause?.code ?? "";
    return neverLeft.has(code) ? { result: "stop", code: "unreachable" } : { result: "unsure", code: "no_answer" };
  }
  // The answer names a message id we don't keep. Reading nothing would hold the connection open.
  await response.body?.cancel().catch(() => {});
  const { status } = response, code = `brevo_${status}`;
  if (response.ok) return { result: "sent", code: null };
  if ([401, 402, 403, 429].includes(status)) return { result: "stop", code };
  // These come from the machine in front of Brevo, which can't say what happened behind it.
  if (status === 502 || status === 504 || status >= 520) return { result: "unsure", code };
  return { result: "retry", code };
}
