import "server-only";
import { createClient } from "@supabase/supabase-js";
import { asSystem } from "@/lib/db";
import { wired } from "@/lib/env";
import { dump } from "./dump.mjs";

/**
 * Backups go to a private bucket in Supabase and not to Drive. A service account has no Drive space of its own, and a file it puts
 * in someone's folder still counts as its own, so Google refuses the upload unless the folder is on a paid Workspace shared drive.
 * This guards against a wrong delete or a bad release. It doesn't guard against losing the Supabase project: for that, somebody
 * runs scripts/backup.mjs now and then and keeps the file elsewhere.
 */
const BUCKET = "backups", DAYS = 30;
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" });
const ours = /^gfgkiit-\d{4}-\d{2}-\d{2}\.json\.gz$/;

export async function backup() {
  if (!wired.storage()) return "off" as const;
  const { storage } = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(15_000) }) },
  });
  const found = await storage.getBucket(BUCKET);
  if (found.data?.public) throw new Error("backup_bucket_is_public");
  if (!found.data) {
    const made = await storage.createBucket(BUCKET, { public: false });
    if (made.error) throw new Error("backup_bucket_missing");
  }
  const { file, counts } = await asSystem((tx) => dump(tx));
  // One file a day. Running this twice replaces today's and can't push out the older ones.
  const sent = await storage.from(BUCKET).upload(`gfgkiit-${day.format(new Date())}.json.gz`, file, { contentType: "application/gzip", upsert: true });
  if (sent.error) throw new Error("backup_not_saved");
  const { data: all } = await storage.from(BUCKET).list("", { limit: 1000 });
  // By age and not by number: /privacy says 30 days, also when some nights were missed.
  const oldest = `gfgkiit-${day.format(new Date(Date.now() - DAYS * 864e5))}.json.gz`;
  const old = (all ?? []).map((f) => f.name).filter((n) => ours.test(n) && n < oldest);
  if (old.length) await storage.from(BUCKET).remove(old);
  return { bytes: file.length, rows: Object.values(counts).reduce((a, b) => a + b, 0), removed: old.length };
}
