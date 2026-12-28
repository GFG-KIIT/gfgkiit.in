"use client";

import { useEffect, useRef, useState } from "react";
import { BotTrap } from "@/components/site/ui";
import type { FormState } from "@/lib/forms";

type Turnstile = { render(el: HTMLElement, options: Record<string, unknown>): string; reset(id: string): void; remove(id: string): void };
const loaded = () => (window as Window & { turnstile?: Turnstile }).turnstile;
let script: Promise<void> | undefined;
const load = () => (script ??= new Promise<void>((done, fail) => {
  const tag = document.createElement("script");
  tag.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  tag.async = true;
  tag.onload = () => done();
  tag.onerror = () => { script = undefined; tag.remove(); fail(); };
  document.head.append(tag);
}));

/** The hidden trap, plus Cloudflare's widget when it's set up. Each answer works once, so every reply from the server asks for a new one. */
export function BotCheck({ siteKey, state }: { siteKey: string | null; state: FormState }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string>(undefined);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!siteKey) return;
    let gone = false;
    load().then(() => {
      if (!gone && box.current) id.current = loaded()?.render(box.current, { sitekey: siteKey, theme: "light", size: "flexible" });
    }, () => !gone && setBlocked(true));
    return () => {
      gone = true;
      if (id.current) loaded()?.remove(id.current);
      id.current = undefined;
    };
  }, [siteKey]);
  useEffect(() => {
    if (state.status !== "idle" && id.current) loaded()?.reset(id.current);
  }, [state]);

  return (
    <>
      <BotTrap />
      {siteKey && (
        <div style={{ gridColumn: "1 / -1", minHeight: 65 }}>
          <div ref={box} />
          {blocked && <p className="t-small" role="alert">The check that you&apos;re a person didn&apos;t load, and this can&apos;t be sent without it. An ad blocker may be stopping challenges.cloudflare.com.</p>}
        </div>
      )}
    </>
  );
}
