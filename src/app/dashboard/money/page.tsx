import { ButtonLink, DataTable, Empty, Fact, FactRow, LinkTabs, PageHead, Pager, Panel, SearchBox, Status, Toolbar, oneParam, pageParam, showMoney } from "@/components/dash";
import { Bills, Owed } from "@/components/dash-money/Bills";
import { Left } from "@/components/dash-money/Left";
import { readBills, readOwed } from "@/components/dash-money/read";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Money" };
const PER = 25;
type Row = { id: string; href: string; title: string; planned: string | null; spent: string; owed: string; total: number };

export default async function MoneyPage({ searchParams }: PageProps<"/dashboard/money">) {
  await requireRoom("money");
  const params = await searchParams;
  const show = oneParam(params.show), q = oneParam(params.q), page = pageParam(params.page), offset = (page - 1) * PER;
  const list = show === "owed" || show === "bills";
  const { sums, bills, owed, events } = await asMe(async (tx) => {
    const [sums] = await tx<{ spent: string; owed: string; waiting: number; bills: number; chapter: string; chapterOwed: string }[]>`
      select coalesce(sum(amount_paise), 0)::text as spent, coalesce(sum(amount_paise) filter (where state = 'to_pay_back'), 0)::text as owed, (count(*) filter (where state = 'to_pay_back'))::int as waiting, count(*)::int as bills,
        coalesce(sum(amount_paise) filter (where event_id is null), 0)::text as chapter, coalesce(sum(amount_paise) filter (where event_id is null and state = 'to_pay_back'), 0)::text as "chapterOwed" from bills`;
    if (list) return { sums, bills: await readBills(tx, { owed: show === "owed", limit: PER, offset }), owed: show === "owed" ? await readOwed(tx) : [], events: [] };
    // Without a search: anything with money on it, and whatever is close enough to be planning or settling up.
    const events = await tx<Row[]>`
      with mine as (
        select e.id, '/dashboard/money/events/' || e.slug as href, e.title, e.starts_at, e.ends_at, b.planned_paise as planned,
          (select coalesce(sum(amount_paise), 0) from bills where event_id = e.id) as spent, (select coalesce(sum(amount_paise), 0) from bills where event_id = e.id and state = 'to_pay_back') as owed
        from events e left join budgets b on b.event_id = e.id)
      select id, href, title, planned::text, spent::text, owed::text, count(*) over ()::int as total from mine
      where case when ${q} = '' then planned is not null or spent > 0 or ends_at > now() - interval '60 days' else position(lower(${q}) in lower(title)) > 0 end
      order by starts_at desc, id limit ${PER} offset ${offset}`;
    return { sums, bills: [], owed: [], events };
  });
  const total = (list ? bills[0]?.total : events[0]?.total) ?? 0;
  const rows = !q && page === 1 ? [...events, { id: "chapter", href: "/dashboard/money/chapter", title: "Not for one event", planned: null, spent: sums.chapter, owed: sums.chapterOwed, total: 0 }] : events;

  return (
    <>
      <PageHead title="Money" line="A record of who spent what. Nothing is paid through this site." actions={<ButtonLink href="/dashboard/money/add">Add a bill</ButtonLink>} />
      <FactRow>
        <Fact value={showMoney(sums.spent)}>spent</Fact>
        <Fact value={showMoney(sums.owed)}>still to pay back</Fact>
      </FactRow>
      <Toolbar end={sums.bills > 0 && <ButtonLink look="quiet" small prefetch={false} href="/dashboard/downloads/bills.csv">Download all bills (CSV)</ButtonLink>}>
        <LinkTabs label="What to look at" param="show" items={[{ value: "", label: "Events" }, { value: "owed", label: "To pay back", count: sums.waiting }, { value: "bills", label: "All bills", count: sums.bills }]} />
        {!list && <SearchBox label="Search every event" />}
      </Toolbar>
      {show === "owed" && owed.length > 0 && <Panel title="Who is waiting"><Owed people={owed} /></Panel>}
      {list ? (
        <Bills rows={bills} withEvent empty={page > 1 ? <PastEnd href={`/dashboard/money?show=${show}`} /> : show === "owed"
          ? <Empty title="Everyone has been paid back">When someone pays for something themselves, their bill waits here until you mark it.</Empty>
          : <Empty title="No bills yet" action={<ButtonLink look="clear" href="/dashboard/money/add">Add a bill</ButtonLink>}>Add one the moment you pay, while the paper is still in your hand.</Empty>} />
      ) : (
        <DataTable
          caption="Money for each event"
          rows={rows}
          rowKey={(e) => e.id}
          href={(e) => e.href}
          columns={[
            { head: "Event", cell: (e) => e.title },
            { head: "Planned", cell: (e) => e.planned !== null && showMoney(e.planned), align: "end" },
            { head: "Spent", cell: (e) => showMoney(e.spent), align: "end" },
            { head: "Left", cell: (e) => e.planned !== null && <Left planned={e.planned} spent={e.spent} />, align: "end" },
            { head: "To pay back", cell: (e) => Number(e.owed) > 0 && <Status tone="waiting">{showMoney(e.owed)}</Status>, align: "end" },
          ]}
          empty={page > 1 ? <PastEnd href="/dashboard/money" /> : q
            ? <Empty title="No event has that name" action={<ButtonLink look="clear" href="/dashboard/money">Show the recent ones</ButtonLink>}>Try fewer letters.</Empty>
            : <Empty title="No recent events">Events show up here from the day they&apos;re made. Search to find one that ended a while ago.</Empty>}
        />
      )}
      <Pager total={total} per={PER} />
    </>
  );
}
