"use client";
import { X } from "lucide-react";
import { useSyncExternalStore } from "react";
import styles from "./dash.module.css";

type Notice = { id: number; message: string; tone: "good" | "bad" };
let now: Notice | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const watchers = new Set<() => void>();
const set = (next: Notice | null) => {
  now = next;
  watchers.forEach((w) => w());
};
const watch = (w: () => void) => {
  watchers.add(w);
  return () => void watchers.delete(w);
};

/** Says one sentence at the bottom of the screen. For results whose button may be gone by now. Bad news stays until it is closed. */
export function say(message: string, tone: Notice["tone"] = "good") {
  clearTimeout(timer);
  set({ id: (now?.id ?? 0) + 1, message, tone });
  if (tone === "good") timer = setTimeout(() => set(null), 6000);
}

/** Lives once, in the dashboard layout. */
export function Notices() {
  const notice = useSyncExternalStore(watch, () => now, () => null);
  return (
    <div className={styles.notices} role="status">
      {notice && (
        <p key={notice.id} data-tone={notice.tone}>
          {notice.message}
          <button type="button" aria-label="Close this message" onClick={() => set(null)}><X size={18} aria-hidden="true" /></button>
        </p>
      )}
    </div>
  );
}
