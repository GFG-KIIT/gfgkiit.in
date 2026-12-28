"use client";
import { useEffect, useSyncExternalStore } from "react";

/** What someone has typed but not sent, kept in this browser only. */
export type Draft = { domain: string; answers: Record<string, string> };
const read = new Map<string, Draft | null>();

function load(key: string): Draft | null {
  if (!read.has(key)) {
    let found: Draft | null = null;
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? "null") as Partial<Draft> | null;
      if (raw && typeof raw.domain === "string" && raw.answers && typeof raw.answers === "object") found = { domain: raw.domain, answers: Object.fromEntries(Object.entries(raw.answers).map(([k, v]) => [k, String(v)])) };
    } catch {}
    read.set(key, found);
  }
  return read.get(key)!;
}
const never = () => () => {};
/** The draft as it was when the form opened. Undefined until the browser has looked. */
export const useKept = (key: string) => useSyncExternalStore<Draft | null | undefined>(never, () => load(key), () => undefined);
/** For the page after someone deletes their account. Signing out clears drafts with a header instead. */
export function ForgetDrafts() {
  useEffect(() => {
    read.clear();
    try {
      for (const key of Object.keys(localStorage)) if (key.startsWith("join:")) localStorage.removeItem(key);
    } catch {}
  }, []);
  return null;
}
/** Private windows and full disks refuse. The form still works, it just forgets. */
export function keep(key: string, draft: Draft | null) {
  read.delete(key);
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
  } catch {}
}
