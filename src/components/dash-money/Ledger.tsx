import { ActionForm, ButtonLink, DashField, DashText, Empty, Fact, FactRow, PageHead, Pager, Panel, Split, showMoney } from "@/components/dash";
import { setBudget } from "@/app/dashboard/money/actions";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { fromPaise } from "./amounts";
import { Bills, Owed } from "./Bills";
import { Left } from "./Left";
import type { readBills, readOwed } from "./read";

export type LedgerProps = {
  title: string;
  /** The event's slug, or "chapter". */
  slug: string;
  /** Only events have a budget. */
  event?: { id: string; planned: string | null; notes: string | null };
  spent: string;
  owed: Awaited<ReturnType<typeof readOwed>>;
  bills: Awaited<ReturnType<typeof readBills>>;
  per: number;
};

/** One event's money, or the chapter's own. */
export function Ledger({ title, slug, event, spent, owed, bills, per }: LedgerProps) {
  const waiting = owed.reduce((sum, p) => sum + Number(p.paise), 0);
  const total = bills[0]?.total ?? 0;
  const add = `/dashboard/money/add?event=${slug}`;
  return (
    <>
      <PageHead back={{ href: "/dashboard/money", label: "money" }} title={title} line="A record only. Nothing is paid through this site." actions={
        <>
          {total > 0 && <ButtonLink look="clear" prefetch={false} href={`/dashboard/downloads/bills.csv?event=${slug}`}>Download CSV</ButtonLink>}
          <ButtonLink href={add}>Add a bill</ButtonLink>
        </>
      } />
      <FactRow>
        {event && event.planned !== null && <Fact value={showMoney(event.planned)}>planned</Fact>}
        <Fact value={showMoney(spent)}>spent</Fact>
        {event && event.planned !== null && <Fact value={<Left planned={event.planned} spent={spent} />}>{Number(event.planned) >= Number(spent) && "left"}</Fact>}
        <Fact value={showMoney(waiting)}>to pay back</Fact>
      </FactRow>
      <Split side={
        <>
          <Panel title="Still to pay back">
            {owed.length ? <Owed people={owed} /> : <p>Nobody is waiting for money.</p>}
          </Panel>
          {event && (
            <Panel title="Budget">
              <ActionForm action={setBudget} fields={{ event: event.id }} submit="Save the budget" defaults={{ planned: event.planned === null ? "" : fromPaise(event.planned), notes: event.notes }}>
                <DashField label="Planned, in rupees" name="planned" optional inputMode="decimal" autoComplete="off" maxLength={20} hint="Leave it empty for no budget." />
                <DashText label="Notes" name="notes" optional rows={3} maxLength={2000} />
              </ActionForm>
            </Panel>
          )}
        </>
      }>
        <Bills rows={bills} empty={Number(spent) > 0 ? <PastEnd href={event ? `/dashboard/money/events/${slug}` : "/dashboard/money/chapter"} /> : <Empty title="No bills yet" action={<ButtonLink look="clear" href={add}>Add a bill</ButtonLink>}>Add one the moment you pay, while the paper is still in your hand.</Empty>} />
        <Pager total={total} per={per} />
      </Split>
    </>
  );
}
