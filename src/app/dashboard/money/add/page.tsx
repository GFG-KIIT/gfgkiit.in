import { io } from "next/cache";
import { ButtonLink, Note, PageHead, Panel, oneParam } from "@/components/dash";
import { today } from "@/components/dash-money/amounts";
import { BillForm } from "@/components/dash-money/BillForm";
import { billEvents, noFiles } from "@/components/dash-money/events";
import { requireRoom } from "@/lib/session";
import { canStore } from "@/lib/storage";
import { addBill } from "../actions";

export const metadata = { title: "Add a bill" };

export default async function AddBillPage({ searchParams }: PageProps<"/dashboard/money/add">) {
  await requireRoom("money", "/dashboard/money/add");
  const { options, start } = await billEvents(oneParam((await searchParams).event));
  await io();
  const latest = today();
  return (
    <>
      <PageHead back={{ href: "/dashboard/money", label: "money" }} title="Add a bill" />
      {!canStore() && <Note>{noFiles}</Note>}
      <Panel>
        <BillForm
          action={addBill}
          submit="Add the bill"
          resetOnOk
          defaults={{ day: latest, event: start, payer: "me" }}
          events={options}
          latest={latest}
          payers={[{ value: "me", label: "I did" }, { value: "other", label: "Someone else" }, { value: "chapter", label: "The chapter's own money" }]}
          canStore={canStore()}
          fileHint="Make sure the total can be read. Only the president and vice president can open it."
          also={<ButtonLink look="quiet" href="/dashboard/money">Done</ButtonLink>}
        />
      </Panel>
    </>
  );
}
