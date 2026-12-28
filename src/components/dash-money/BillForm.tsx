"use client";
import type { ReactNode } from "react";
import { ActionForm, DashField, DashSelect, FieldRow, type Defaults, type Fields } from "@/components/dash";
import { failed, type Action } from "@/lib/action";
import { shrink } from "@/lib/shrink";
import styles from "./money.module.css";

/** Photos leave the phone small, because hall wifi is slow. Anything the browser can't open goes as it is, and the server decides. */
const smaller = (action: Action): Action => async (last, data) => {
  const file = data.get("file");
  if (file instanceof File && file.size) {
    const typed = Object.fromEntries([...data].filter((pair): pair is [string, string] => typeof pair[1] === "string"));
    if (file.type.startsWith("image/")) data.set("file", await shrink(file, 1800, 0.8).catch(() => file));
    if ((data.get("file") as File).size > 4_000_000) return failed("Not saved yet.", typed, { file: "That file is over 4 MB. Take a photo of the bill instead." });
  }
  return action(last, data);
};

type Option = { value: string; label: string };
/** One form for adding a bill and for corrections. */
export function BillForm({ action, submit, fields, defaults, events, latest, payers, states, canStore, fileHint, resetOnOk, also }: {
  action: Action; submit: string; fields?: Fields; defaults: Defaults;
  events: Option[]; /** Today in India: no bill is from the future. */ latest: string; payers: Option[]; states?: Option[];
  canStore: boolean; fileHint: string; resetOnOk?: boolean; also?: ReactNode;
}) {
  return (
    <ActionForm action={smaller(action)} aloud={!resetOnOk} submit={submit} fields={fields} defaults={defaults} resetOnOk={resetOnOk} also={also}>
      <DashField label="What was it for?" name="title" maxLength={140} autoComplete="off" placeholder="Printing 40 posters" />
      <FieldRow>
        <DashField label="How much, in rupees?" name="amount" inputMode="decimal" autoComplete="off" maxLength={20} placeholder="1250.50" />
        <DashField label="Date on the bill" name="day" type="date" min="2020-01-01" max={latest} />
      </FieldRow>
      {canStore && <DashField label="Photo of the bill, or a PDF" name="file" type="file" accept="image/*,application/pdf" optional hint={fileHint} />}
      <DashSelect label="Which event?" name="event" options={events} />
      {/* The name field shows itself through CSS, so clearing the form clears this too. */}
      <div className={styles.payer}>
        <DashSelect label="Who paid?" name="payer" options={payers} hint="Only who it was. Never write bank or UPI details here: nothing is paid through this site." />
        <DashField label="Their name" name="payerName" maxLength={80} autoComplete="off" />
      </div>
      {states && <DashSelect label="Paid back?" name="state" options={states} />}
    </ActionForm>
  );
}
