"use client";

import { useSend } from "@/components/contact/useSend";
import { Button } from "@/components/site/ui";
import { type ActionState, failed, idleAction } from "@/lib/action";
import { leaveLine, checkInPass } from "./actions";
import s from "./pass.module.css";

const lost = (): ActionState => failed("That didn't reach us. Check your connection and press it again.");

/* The code travels in a field and not with .bind(): without JavaScript, a form whose action had bound arguments never got an answer here (Next 16.5.3). */

/** For someone on the waitlist. A seat can't be given back: whoever books, comes. A details element, so the "are you sure" step works without JavaScript too. */
export function LeaveLine({ code }: { code: string }) {
  const { state, pending, form } = useSend(leaveLine, idleAction, lost);
  return (
    <details className={s.cancel}>
      <summary>Leave the waitlist</summary>
      <form {...form}>
        <input type="hidden" name="code" value={code} />
        <p>You&apos;d lose your spot in the line. Joining again puts you at the end.</p>
        <Button type="submit" look="clear" aria-disabled={pending}>{pending ? "One second…" : "Yes, leave the waitlist"}</Button>
        <p role="alert" className={s.bad}>{state.status === "error" && state.message}</p>
      </form>
    </details>
  );
}

export function CheckIn({ code }: { code: string }) {
  const { state, pending, form } = useSend(checkInPass, idleAction, lost);
  return (
    <form {...form} className={s.door}>
      <input type="hidden" name="code" value={code} />
      <Button type="submit" aria-disabled={pending}>{pending ? "Checking in…" : "Check in"}</Button>
      <p role="status" className={state.status === "error" ? s.bad : undefined}>{state.message ?? "Only people running this event see this button."}</p>
    </form>
  );
}
