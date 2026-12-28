"use client";

import { type RefObject, type SubmitEvent, useActionState, useEffect, useRef, useState, useTransition } from "react";

/**
 * One form, two ways to send it. Without JavaScript the browser posts it to the action itself.
 * With JavaScript `onSubmit` sends it, so the fields aren't emptied, a second click does nothing, and a dropped connection becomes a sentence.
 */
export function useSend<S>(send: (last: Awaited<S>, data: FormData) => Promise<Awaited<S>>, first: Awaited<S>, lost: (values: Record<string, string>) => Awaited<S>, form?: RefObject<HTMLFormElement | null>) {
  const [posted, action] = useActionState<S, FormData>(send, first);
  const [answer, setAnswer] = useState<Awaited<S>>();
  const [pending, start] = useTransition();
  const busy = useRef(false);
  const opened = useRef(0);
  useEffect(() => {
    // Someone may have typed all of it before this script woke up. That time counts, so they aren't taken for a bot.
    const early = [...(form?.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea") ?? [])].some((el) => el.value !== el.defaultValue);
    opened.current = early ? 0 : performance.now();
  }, [form]);
  const state = answer ?? posted;

  const onSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy.current) return;
    busy.current = true;
    const data = new FormData(e.currentTarget);
    data.set("took", String(Math.round(performance.now() - opened.current)));
    start(async () => {
      try {
        const reply = await send(state, data);
        setAnswer(() => reply);
      } catch {
        const values = Object.fromEntries([...data].filter((pair): pair is [string, string] => typeof pair[1] === "string"));
        setAnswer(() => lost(values));
      } finally {
        busy.current = false;
      }
    });
  };
  return { state, pending, form: { action, onSubmit, noValidate: true } };
}
