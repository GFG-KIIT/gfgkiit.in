import "server-only";
import type { Tx } from "@/lib/db";
import type { BillState } from "./amounts";

export type Bill = { id: string; title: string; paise: string; spentOn: Date; state: BillState; payer: string; hasFile: boolean; event: string | null; slug: string | null };
/**
 * Bills the person asking may see; the database decides which.
 * `event` is an id, "chapter" for bills that belong to no event, or null for all of them.
 */
export const readBills = (tx: Tx, { event = null, owed = false, limit = 50, offset = 0 }: { event?: string | null; owed?: boolean; limit?: number; offset?: number }) => tx<(Bill & { total: number })[]>`
  select b.id, b.title, b.amount_paise as paise, b.spent_on as "spentOn", b.state, ${payerName(tx)} as payer, b.file_path is not null as "hasFile", e.title as event, e.slug, count(*) over ()::int as total
  from bills b left join events e on e.id = b.event_id left join people p on p.id = b.paid_by
  where (${event}::text is null or coalesce(b.event_id::text, 'chapter') = ${event}) and (not ${owed} or b.state = 'to_pay_back')
  order by b.spent_on desc, b.created_at desc, b.id limit ${limit} offset ${offset}`;

/** A deleted account leaves its bills behind, but not its name. Needs bills as b and people as p. */
export const payerName = (tx: Tx) => tx`coalesce(p.name, b.paid_by_name, case when b.state = 'not_needed' then 'The chapter' else 'Someone who has left' end)`;

/** Who is still waiting for money, and how much. */
export const readOwed = (tx: Tx, event: string | null = null) => tx<{ payer: string; paise: string; bills: number }[]>`
  select ${payerName(tx)} as payer, sum(b.amount_paise)::text as paise, count(*)::int as bills
  from bills b left join people p on p.id = b.paid_by
  where b.state = 'to_pay_back' and (${event}::text is null or coalesce(b.event_id::text, 'chapter') = ${event})
  group by b.paid_by, 1 order by sum(b.amount_paise) desc`;
