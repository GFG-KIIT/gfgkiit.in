import "server-only";
import type { Tx } from "@/lib/db";
import { forWhom } from "./shared";

export type Choice = { value: string; label: string };
type Row = { id: string; name: string; domain: string | null };
const asPick = (p: Row): Choice => ({ value: p.id, label: p.domain ? `${p.name}, ${forWhom(p.domain)}` : p.name });

/** Who can be given something: approved people only, by name and domain. With `domains`, only their people. `keep` stays in the list even if they've moved or left. */
export async function owners(tx: Tx, { domains, first, keep }: { domains?: string[] | null; /** This domain comes first. */ first?: string | null; keep?: string | null }) {
  const rows = await tx<Row[]>`
    select id, name, domain from people
    where (status = 'approved' and ${domains ? tx`domain = any(${domains})` : tx`true`}) or id = ${keep ?? null}
    order by domain is distinct from ${first ?? null}, domain nulls first, name, id`;
  return rows.map(asPick);
}
export const HIDDEN_EVENT = "An event that isn't published yet";
/** Events to hang something on, newest first. `keep` is always among them: a choice missing from the form would be wiped by the next save. */
export async function eventPicks(tx: Tx, keep?: string | null) {
  const rows = await tx<Choice[]>`
    select value, label from (
      select id as value, title as label, starts_at from events where state <> 'cancelled' or id = ${keep ?? null} order by id is not distinct from ${keep ?? null}::uuid desc, starts_at desc limit 80
    ) e order by starts_at desc`;
  // An admin can't read drafts, so theirs has no name here.
  return keep && !rows.some((e) => e.value === keep) ? [{ value: keep, label: HIDDEN_EVENT }, ...rows] : rows;
}
