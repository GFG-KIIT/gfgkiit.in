"use client";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, type SubmitEvent } from "react";
import { failed, idleAction, type Action, type ActionState } from "@/lib/action";

let news = false;
/** True once after something was saved, for the line that now says what changed. */
export const takeNews = () => {
  const had = news;
  news = false;
  return had;
};

/** Sends a form without React emptying it afterwards, and turns a lost connection into a sentence. */
export function useSend(action: Action, done?: (result: ActionState) => void) {
  const form = useRef<HTMLFormElement>(null);
  const [state, send, pending] = useActionState<ActionState, FormData>(async (last, data) => {
    let result: ActionState;
    try {
      result = await action(last, data);
    } catch (error) {
      unstable_rethrow(error);
      result = failed(navigator.onLine ? "Something broke on our side, so this may not have saved. Reload the page to check." : "You’re offline, so this wasn’t sent. Try again when you have a signal.");
    }
    if (result.status === "ok") news = true;
    done?.(result);
    return result;
  }, idleAction);
  useEffect(() => {
    if (state.status !== "error") return;
    const first = form.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    (first?.matches("fieldset") ? first.querySelector("input") : first)?.focus();
  }, [state]);
  const onSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => send(data));
  };
  return { state, pending, form: { ref: form, action: send, onSubmit, noValidate: true, "aria-busy": pending } };
}
