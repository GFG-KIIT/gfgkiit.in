import "server-only";
import { createHash } from "node:crypto";
import { failed, ok, type ActionState } from "./action";
import type { Tx } from "./db";

/** What a notes form was filled from. Goes to ActionForm as `seen`. */
export const notesSeen = (notes: string | null) => createHash("md5").update(notes ?? "").digest("hex");

/**
 * Saves shared notes only over the words the form was filled from, because nothing keeps the old ones.
 * If somebody else got there first, their words come back beside what was typed. Null when the row is gone, or not this person's to change.
 */
export async function saveOver(tx: Tx, table: "sponsors" | "messages", id: string, notes: string, seen: string, done: string): Promise<ActionState | null> {
  const rows = await tx`
    update ${tx(table)} set notes = ${notes || null}
    where id = ${id} and (md5(coalesce(notes, '')) = ${seen} or coalesce(notes, '') = ${notes}) returning id`;
  if (rows.length) return ok(done, { seen: notesSeen(notes) });
  const [now] = await tx<{ notes: string | null }[]>`select notes from ${tx(table)} where id = ${id}`;
  if (!now || notesSeen(now.notes) === seen) return null;
  const why = now.notes ? "Somebody else changed this while you were typing. Copy what you want to keep from theirs into yours, then save again." : "Somebody else emptied this while you were typing. Save again to put yours in.";
  return { ...failed(`Not saved yet. ${why}`, { notes }), data: { seen: notesSeen(now.notes), theirs: now.notes } };
}
