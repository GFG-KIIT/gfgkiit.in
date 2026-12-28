"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { stopAsking, takeSlot, withdraw } from "@/app/(site)/join/actions";
import { Button } from "@/components/site/ui";
import { takeNews, useSend } from "./form";
import s from "./join.module.css";

/** The first line of a status. After a save the page gets shorter or longer, so it comes to the reader and takes the focus. */
export function News({ as: Tag = "h2", className = "t-title", children }: { as?: "h2" | "p"; className?: string; children: ReactNode }) {
  const line = useRef<HTMLHeadingElement & HTMLParagraphElement>(null);
  useEffect(() => {
    if (!takeNews()) return;
    line.current?.focus({ preventScroll: true });
    line.current?.scrollIntoView({ block: "center" });
  });
  return <Tag ref={line} tabIndex={-1} className={`${className} ${s.news}`}>{children}</Tag>;
}

export type FreeDay = { day: string; slots: { id: string; time: string; place: string }[] };

/** The free interview times, by day. */
export function PickTime({ application, days, submit }: { application: string; days: FreeDay[]; submit: string }) {
  const { state, pending, form } = useSend(takeSlot);
  return (
    <form {...form} className={s.times}>
      <input type="hidden" name="application" value={application} />
      {days.map(({ day, slots }) => (
        <fieldset key={day} role="radiogroup" className={s.pills}>
          <legend>{day}</legend>
          {slots.map((slot) => (
            <label key={slot.id}>
              <input type="radio" name="slot" value={slot.id} required />
              <span>{slot.time}<small>{slot.place}</small></span>
            </label>
          ))}
        </fieldset>
      ))}
      <div className={s.send}>
        <Button type="submit" aria-disabled={pending || undefined}>{pending ? "Saving" : submit}</Button>
        <p role="status" className={s.answer} data-tone={state.status}>{pending ? "" : state.message}</p>
      </div>
    </form>
  );
}

/** Folded away, with a second press inside, so nobody leaves by accident. Without a drive's `application`, `me` takes back their request to be a member. */
export function Withdraw({ application, me, children }: { application?: string; me?: string; children: ReactNode }) {
  const { state, pending, form } = useSend(application ? withdraw : stopAsking);
  return (
    <details className={s.fold}>
      <summary>Withdraw my application</summary>
      <form {...form}>
        <p>{children}</p>
        {application ? <input type="hidden" name="application" value={application} /> : <input type="hidden" name="me" value={me} />}
        <Button type="submit" look="clear" aria-disabled={pending || undefined}>{pending ? "Withdrawing" : "Yes, withdraw it"}</Button>
        <p role="status" className={s.answer} data-tone={state.status}>{pending ? "" : state.message}</p>
      </form>
    </details>
  );
}
