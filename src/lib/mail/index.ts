import "server-only";
import { wired } from "../env";
import { runMail } from "./queue";

/**
 * Sends what is waiting. Call it inside after() once something is queued, so nobody waits for the post.
 * Never throws: the mail stays in the queue, and the nightly job tries again.
 */
export async function flushMail(): Promise<void> {
  if (!wired.database()) return;
  try { await runMail(); }
  // The code only. A database error's own words can hold an address.
  catch (e) { console.error("Mail stopped:", (e as { code?: string })?.code ?? "unknown"); }
}
