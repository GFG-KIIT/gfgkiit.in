import type { Instrumentation } from "next";

const MINUTE = 60_000;
/** When each error was last sent. Lives as long as this copy of the server does. */
const told = new Map<string, number>();

/** Messages can quote what somebody typed, so anything that could be a person, a pass or a key is cut out. */
export const scrub = (text: string) => text
  .split("\n")[0]
  .replace(/[a-z][a-z+]*:\/\/\S+/gi, "[address]")
  .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+/g, "[email]")
  .replace(/(["'`]).*?\1/g, "[value]")
  .replace(/=\s*\([^)]*\)/g, "=([value])")
  .replace(/\b(?=[\w-]*\d)[\w-]{16,}\b/g, "[id]")
  .replace(/\+?\d[\d\s-]{5,}\d/g, "[number]")
  .slice(0, 200);

/**
 * One line for every error on the server. It names the route's pattern ("/pass/[code]"), never the address somebody opened,
 * because that can hold a pass or a search. Set ERROR_WEBHOOK_URL to a Discord or Slack webhook to hear about it as well.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const e = error as { name?: unknown; message?: unknown; digest?: unknown; code?: unknown } | null;
  const short = (v: unknown) => (typeof v === "string" && /^[\w:.-]{1,60}$/.test(v) ? v : undefined);
  const digest = short(e?.digest);
  const line = [
    "error", context.routeType, request.method, context.routePath,
    short(e?.name) ?? "Error", short(e?.code) && `code=${short(e?.code)}`, digest && `digest=${digest}`,
    scrub(typeof e?.message === "string" ? e.message : "something that wasn't an error was thrown"),
  ].filter(Boolean).join(" ");
  console.error(line);

  const url = process.env.ERROR_WEBHOOK_URL;
  if (!url) return;
  const key = digest ?? line, now = Date.now();
  if (now - (told.get(key) ?? 0) < MINUTE) return;
  told.forEach((at, k) => now - at >= MINUTE && told.delete(k));
  told.set(key, now);
  const text = `GFG KIIT site: ${line}`;
  // Discord reads `content`, Slack reads `text`. A dead webhook must not cause a second error.
  await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: text, text, allowed_mentions: { parse: [] } }), signal: AbortSignal.timeout(3000) }).catch(() => console.error("error alert could not be sent"));
};
