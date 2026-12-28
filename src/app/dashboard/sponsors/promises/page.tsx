import Link from "next/link";
import { DataTable, Empty, InlineAction, PageHead, Toolbar } from "@/components/dash";
import { Rooms } from "@/components/dash-sponsors/Rooms";
import { keptPrivate } from "@/components/dash-sponsors/shared";
import { Due } from "@/components/dash-tasks/Due";
import { asMe, requireRoom } from "@/lib/session";
import { tickPromise } from "../actions";

export const metadata = { title: "Promises to sponsors" };
type Owed = { id: string; what: string; day: string | null; days: number | null; sponsor: string; sponsorId: string; owner: string | null; event: string | null };

export default async function PromisesPage() {
  await requireRoom("sponsors", "/dashboard/sponsors/promises");
  const { rows, total } = await asMe(async (tx) => ({
    // A sponsor who said no is owed nothing.
    rows: await tx<Owed[]>`
      select x.id, x.what, x.due_on::text as day, x.due_on - (now() at time zone 'Asia/Kolkata')::date as days, s.name as sponsor, s.id as "sponsorId", p.name as owner, e.title as event
      from sponsor_promises x join sponsors s on s.id = x.sponsor_id left join people p on p.id = s.owner_id left join events e on e.id = s.event_id
      where x.done_at is null and s.stage <> 'declined' order by x.due_on nulls last, lower(s.name), x.id`,
    total: (await tx<{ n: number }[]>`select count(*)::int as n from sponsors`)[0].n,
  }));
  return (
    <>
      <PageHead title="Promises we owe" line={`Everything we told a sponsor we'd do and haven't yet. ${keptPrivate}`} />
      <Toolbar><Rooms sponsors={total} owed={rows.length} /></Toolbar>
      <DataTable
        caption="Undelivered promises, latest first"
        rows={rows}
        rowKey={(p) => p.id}
        columns={[
          { head: "Promise", cell: (p) => p.what, width: "36%" },
          { head: "Due", cell: (p) => <Due days={p.days} day={p.day} />, phone: "beside" },
          { head: "Sponsor", cell: (p) => <Link href={`/dashboard/sponsors/${p.sponsorId}`}>{p.sponsor}</Link> },
          { head: "Who", cell: (p) => p.owner },
          { head: "Event", cell: (p) => p.event },
        ]}
        actions={(p) => <InlineAction action={tickPromise} fields={{ id: p.id, done: "yes" }} about={`${p.what}, for ${p.sponsor}`}>Delivered</InlineAction>}
        empty={<Empty title="We don't owe anyone anything">When you promise a sponsor something, add it on their page. It stays here until it&apos;s delivered.</Empty>}
      />
    </>
  );
}
