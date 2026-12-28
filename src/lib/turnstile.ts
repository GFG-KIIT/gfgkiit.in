import "server-only";
import { siteUrl, wired } from "./env";

/** For the page: the key the widget needs, or null when the bot check is off. */
export const botCheckKey = () => (wired.turnstile() ? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY! : null);

/**
 * Asks Cloudflare whether the widget's answer is real and was given on this site. Anything unclear counts as no.
 * Returns a sentence for the form, or null when all is well. Off when the keys aren't set.
 */
export async function botCheckProblem(data: FormData): Promise<string | null> {
  if (!wired.turnstile()) return null;
  const token = data.get("cf-turnstile-response");
  if (typeof token !== "string" || !token || token.length > 2048) return "The check that you're a person hasn't finished. Give it a moment and send this again. It needs JavaScript.";
  try {
    const answer = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token }),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    const result = (await answer.json()) as { success?: boolean; hostname?: string };
    if (result.success === true && result.hostname === new URL(siteUrl()).hostname) return null;
    return "The check that you're a person didn't pass. Try it once more.";
  } catch {
    return "We couldn't reach the service that checks you're a person, so nothing was saved. Try again in a minute.";
  }
}
