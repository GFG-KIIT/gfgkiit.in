import type { ReactNode } from "react";
import { DataTable, InlineAction, Status, showDay, showMoney } from "@/components/dash";
import { setPaidBack } from "@/app/dashboard/money/actions";
import { billStates } from "./amounts";
import type { Bill } from "./read";

const tone = { to_pay_back: "waiting", paid_back: "good", not_needed: "plain" } as const;

export function Bills({ rows, withEvent, empty }: { rows: Bill[]; withEvent?: boolean; empty: ReactNode }) {
  return (
    <DataTable
      caption="Bills"
      rows={rows}
      rowKey={(b) => b.id}
      href={(b) => `/dashboard/money/bills/${b.id}`}
      columns={[
        { head: "What for", cell: (b) => b.title },
        { head: "Amount", cell: (b) => showMoney(b.paise), align: "end" },
        { head: "Who paid", cell: (b) => b.payer },
        ...(withEvent ? [{ head: "Event", cell: (b: Bill) => b.event ?? "The chapter" }] : []),
        { head: "Date", cell: (b) => showDay(b.spentOn), width: "17ch" },
        { head: "Bill", cell: (b) => (b.hasFile ? "Attached" : "Missing"), phone: "hide" as const },
        { head: "State", cell: (b) => <Status tone={tone[b.state]}>{billStates[b.state]}</Status>, phone: "beside" as const },
      ]}
      actions={(b) => b.state === "to_pay_back"
        ? <InlineAction action={setPaidBack} fields={{ id: b.id, to: "paid_back" }} about={b.title}>Mark paid back</InlineAction>
        : b.state === "paid_back" && <InlineAction action={setPaidBack} fields={{ id: b.id, to: "to_pay_back" }} look="quiet" about={b.title}>Undo</InlineAction>}
      empty={empty}
    />
  );
}

/** What is planned, spent, left and owed, in one line of reading. */
export function Owed({ people }: { people: { payer: string; paise: string; bills: number }[] }) {
  return (
    <ul style={{ overflowWrap: "anywhere" }}>
      {people.map((p, i) => <li key={i}><b>{showMoney(p.paise)}</b> to {p.payer}{p.bills > 1 && `, for ${p.bills} bills`}</li>)}
    </ul>
  );
}
