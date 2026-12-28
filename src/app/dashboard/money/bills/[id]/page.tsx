import { io } from "next/cache";
import { notFound } from "next/navigation";
import { ButtonLink, ConfirmButton, InlineAction, Note, PageHead, Pairs, Panel, Split, Status, showDay, showMoney } from "@/components/dash";
import { billStates, fromPaise, today, type BillState } from "@/components/dash-money/amounts";
import { BillForm } from "@/components/dash-money/BillForm";
import { billEvents, noFiles } from "@/components/dash-money/events";
import styles from "@/components/dash-money/money.module.css";
import { payerName } from "@/components/dash-money/read";
import { asMe, requireRoom } from "@/lib/session";
import { canStore } from "@/lib/storage";
import { changeBill, deleteBill, setPaidBack } from "../../actions";

export const metadata = { title: "Bill" };
type Row = { id: string; title: string; paise: string; day: string; state: BillState; payer: string; addedBy: string | null; file: "none" | "pdf" | "picture"; eventId: string | null; event: string | null; slug: string | null };

export default async function BillPage({ params }: PageProps<"/dashboard/money/bills/[id]">) {
  const { id } = await params;
  await requireRoom("money", `/dashboard/money/bills/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [bill] = await asMe((tx) => tx<Row[]>`
    select b.id, b.title, b.amount_paise as paise, b.spent_on::text as day, b.state, ${payerName(tx)} as payer, a.name as "addedBy",
      case when b.file_path is null then 'none' when b.file_path like '%.pdf' then 'pdf' else 'picture' end as file, b.event_id as "eventId", e.title as event, e.slug
    from bills b left join people p on p.id = b.paid_by left join people a on a.id = b.added_by left join events e on e.id = b.event_id where b.id::text = ${id.toLowerCase()}`);
  if (!bill) notFound();
  const { options } = await billEvents();
  await io();
  const latest = today();
  const file = `/dashboard/money/bills/${bill.id}/file`;
  return (
    <>
      <PageHead
        back={bill.slug ? { href: `/dashboard/money/events/${bill.slug}`, label: bill.event! } : { href: "/dashboard/money/chapter", label: "the bills" }}
        title={bill.title}
        line={`${showMoney(bill.paise)}, paid by ${bill.payer === "The chapter" ? "the chapter" : bill.payer}`}
        actions={bill.state === "to_pay_back" && <InlineAction action={setPaidBack} fields={{ id: bill.id, to: "paid_back" }} look="solid" small={false}>Mark paid back</InlineAction>}
      />
      <Split side={
        <Panel title="The bill">
          {bill.file === "none" && <p>No photo was added. You can add one in the form.</p>}
          {bill.file === "pdf" && <ButtonLink look="clear" href={file} prefetch={false}>Download the PDF</ButtonLink>}
          {bill.file === "picture" && (
            <a href={file} target="_blank" rel="noopener">
              {/* Private, so it comes from our own route and stays away from the image optimizer and its cache. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={file} alt={`Photo of the bill for ${bill.title}. Opens full size.`} className={styles.photo} />
            </a>
          )}
        </Panel>
      }>
        <Panel>
          <Pairs items={[
            { label: "State", value: <Status tone={bill.state === "paid_back" ? "good" : bill.state === "to_pay_back" ? "waiting" : "plain"}>{billStates[bill.state]}</Status> },
            { label: "Amount", value: showMoney(bill.paise) },
            { label: "Date", value: showDay(bill.day) },
            { label: "Who paid", value: bill.payer },
            { label: "Event", value: bill.event ?? "Not for one event" },
            { label: "Added by", value: bill.addedBy },
          ]} />
        </Panel>
          <Panel title="Correct this bill" actions={<ConfirmButton action={deleteBill} fields={{ id: bill.id }} small label="Delete" title={`Delete the bill for ${bill.title}?`} what={`${showMoney(bill.paise)} leaves the totals, and the photo or PDF goes too. This can't be undone.`} confirm="Delete the bill" keep="Keep it" />}>
            {!canStore() && <Note>{noFiles}</Note>}
            <BillForm
              key={`${bill.state}${bill.payer}${bill.file}`}
              action={changeBill}
              submit="Save the changes"
              fields={{ id: bill.id }}
              defaults={{ title: bill.title, amount: fromPaise(bill.paise), day: bill.day, event: bill.eventId ?? "chapter", payer: "keep", state: bill.state }}
              events={options}
              latest={latest}
              payers={[{ value: "keep", label: bill.payer }, { value: "other", label: "Someone else" }, ...(bill.payer === "The chapter" ? [] : [{ value: "chapter", label: "The chapter's own money" }])]}
              states={Object.entries(billStates).map(([value, label]) => ({ value, label }))}
              canStore={canStore()}
              fileHint={bill.file === "none" ? "Make sure the total can be read." : "Only if you want to replace the one there now."}
            />
          </Panel>
      </Split>
    </>
  );
}
