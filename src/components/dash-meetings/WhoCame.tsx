"use client";
import { Search } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useId, useOptimistic, useState } from "react";
import { markCame } from "@/app/dashboard/meetings/actions";
import { say } from "@/components/dash";
import styles from "./came.module.css";

export type Person = { id: string; name: string; /** Their domain, when the meeting is for everyone. */ from?: string };

/** Ticks save one by one, so a phone that goes to sleep loses nothing. A tick that fails comes back off and says so. */
export function WhoCame({ meeting, people, came }: { meeting: string; people: Person[]; came: string[] }) {
  const id = useId();
  const [typed, setTyped] = useState("");
  const [here, mark] = useOptimistic(came, (list, tick: { person: string; on: boolean }) => (tick.on ? [...list, tick.person] : list.filter((p) => p !== tick.person)));
  const tick = (person: string, on: boolean) => startTransition(async () => {
    mark({ person, on });
    try {
      const result = await markCame(meeting, person, on);
      if (result.status === "error") say(result.message ?? "That tick didn't save. Try again.", "bad");
    } catch (error) {
      unstable_rethrow(error);
      say(navigator.onLine ? "That tick may not have saved. Reload to check." : "You're offline, so that tick wasn't saved.", "bad");
    }
  });
  // Whoever was already ticked comes first. Set once, so no row moves under a finger.
  const [first] = useState(() => new Set(came));
  const wanted = typed.trim().toLowerCase();
  const shown = [...people].sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id))).filter((p) => `${p.name} ${p.from ?? ""}`.toLowerCase().includes(wanted));
  return (
    <div className={styles.came}>
      <p role="status">{here.length} of {people.length} came</p>
      {people.length > 8 && (
        <div className={styles.find}>
          <label htmlFor={id} className="sr-only">Find a person</label>
          <Search size={18} aria-hidden="true" />
          <input id={id} type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Find a person" autoComplete="off" />
        </div>
      )}
      {shown.length ? (
        <ul>
          {shown.map((p) => (
            <li key={p.id}>
              <label>
                <input type="checkbox" checked={here.includes(p.id)} onChange={(e) => tick(p.id, e.target.checked)} />
                <span>{p.name}{p.from && <small>{p.from}</small>}</span>
              </label>
            </li>
          ))}
        </ul>
      ) : <p>Nobody by that name.</p>}
    </div>
  );
}
