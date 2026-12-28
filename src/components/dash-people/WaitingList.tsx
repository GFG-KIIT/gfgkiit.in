"use client";
import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { Avatar, Button, ButtonLink, say } from "@/components/dash";
import { approvePeople, declinePeople, putBack } from "@/app/dashboard/people/actions";
import { failed, idleAction, type Action } from "@/lib/action";
import styles from "./people.module.css";

type Row = { id: string; name: string; avatar: string | null; about: string; email: string | null; /** What they wrote when they applied. */ why: string | null; made: string | null; /** Has a domain, so they can be approved. */ ready: boolean; /** What this row said, to send back with an approval. */ seen: string; at: number };
type Handled = Row & { as: "approved" | "declined" };

async function run(action: Action, people: Row[]) {
  const data = new FormData();
  data.set("ids", people.map((p) => p.id).join());
  data.set("seen", people.map((p) => p.seen).join());
  try {
    return await action(idleAction, data);
  } catch {
    return failed("That didn't reach the site. Check your signal and try again.");
  }
}

/** Everyone who can open this list decides on it, with one tap each. Whoever you've dealt with stays in place with an undo until you leave the list. After that a lead finds it under Members or Declined. */
export function WaitingList({ rows, empty }: { rows: Row[]; empty: ReactNode }) {
  const [handled, setHandled] = useState<Handled[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, start] = useTransition();
  const waiting = rows.filter((r) => !handled.some((h) => h.id === r.id));
  const all: (Row | Handled)[] = [...waiting, ...handled].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const chosen = waiting.filter((r) => picked.includes(r.id));

  const decide = (people: Row[], as: Handled["as"]) => {
    const able = as === "approved" ? people.filter((p) => p.ready) : people;
    if (busy || !able.length) return;
    const ids = able.map((p) => p.id);
    // Move them first, so the row doesn't blink out when the fresh list arrives.
    setHandled((h) => [...h, ...able.map((p) => ({ ...p, as }))]);
    setPicked((p) => p.filter((id) => !ids.includes(id)));
    start(async () => {
      const result = await run(as === "approved" ? approvePeople : declinePeople, able);
      const done = String(result.data?.done ?? "").split(",");
      start(() => setHandled((h) => h.filter((p) => !ids.includes(p.id) || done.includes(p.id))));
      if (result.message) say(result.message, result.status === "ok" ? "good" : "bad");
    });
  };
  const undo = (person: Handled) => {
    if (busy) return;
    start(async () => {
      const result = await run(putBack, [person]);
      if (result.status === "ok") start(() => setHandled((h) => h.filter((p) => p.id !== person.id)));
      if (result.message) say(result.message, result.status === "ok" ? "good" : "bad");
    });
  };

  if (!all.length) return <div className={styles.paper}>{empty}</div>;
  const every = waiting.length > 0 && chosen.length === waiting.length;
  return (
    <div className={styles.paper} aria-busy={busy}>
      {waiting.length > 1 && (
        <div className={styles.bulk} data-on={chosen.length > 0 || undefined}>
          <label className={styles.tick}>
            <input type="checkbox" checked={every} ref={(el) => { if (el) el.indeterminate = chosen.length > 0 && !every; }} onChange={() => setPicked(every ? [] : waiting.map((r) => r.id))} />
            <span>{chosen.length ? `${chosen.length} picked` : "Pick everyone here"}</span>
          </label>
          {chosen.length > 0 && (
            <div className={styles.pair}>
              <Button small aria-disabled={busy || undefined} onClick={() => decide(chosen, "approved")}>Approve {chosen.length}</Button>
              <Button small look="clear" bad aria-disabled={busy || undefined} onClick={() => decide(chosen, "declined")}>Decline {chosen.length}</Button>
            </div>
          )}
        </div>
      )}
      <ul className={styles.waiting}>
        {all.map((p) => "as" in p ? (
          <li key={p.id} data-done>
            <p><strong>{p.name}</strong> {p.as}</p>
            <Button small look="clear" aria-disabled={busy || undefined} onClick={() => undo(p)}>Undo<span className="sr-only">: {p.name}</span></Button>
          </li>
        ) : (
          <li key={p.id}>
            {waiting.length > 1 && (
              <label className={styles.tick}>
                <input type="checkbox" checked={picked.includes(p.id)} onChange={(e) => setPicked((list) => e.target.checked ? [...list, p.id] : list.filter((id) => id !== p.id))} />
                <span className="sr-only">Pick {p.name}</span>
              </label>
            )}
            <Avatar name={p.name} src={p.avatar} size={44} />
            <div className={styles.about}>
              <Link href={`/dashboard/people/${p.id}`}>{p.name}</Link>
              <p>{p.about}</p>
              {p.email && <p>{p.email}</p>}
              {p.why ? <blockquote>{p.why}</blockquote> : <p>They haven&apos;t written anything.</p>}
              {p.made && <blockquote>{p.made}</blockquote>}
            </div>
            <div className={styles.pair}>
              {p.ready
                ? <Button small look="clear" aria-disabled={busy || undefined} onClick={() => decide([p], "approved")}>Approve<span className="sr-only">: {p.name}</span></Button>
                : <ButtonLink small look="clear" href={`/dashboard/people/${p.id}`}>Pick a domain<span className="sr-only">: {p.name}</span></ButtonLink>}
              <Button small look="clear" bad aria-disabled={busy || undefined} onClick={() => decide([p], "declined")}>Decline<span className="sr-only">: {p.name}</span></Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
