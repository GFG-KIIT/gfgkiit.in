"use client";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { pasteRoster, type RosterState } from "@/app/dashboard/people/add/actions";
import { Button, DataTable, Fact, FactRow, Note, Panel, Status } from "@/components/dash";
import field from "@/components/site/ui.module.css";
import styles from "./people.module.css";

const start: RosterState = { status: "idle", text: "", lines: [], heading: false, over: 0 };

export function RosterForm({ domains }: { domains: { value: string; label: string }[] }) {
  const [list, setList] = useState("");
  const result = useRef<HTMLDivElement>(null);
  const [state, send, busy] = useActionState<RosterState, FormData>(async (last, data) => {
    try {
      const next = await pasteRoster(last, data);
      if (next.status === "saved") setList(next.text);
      return next;
    } catch {
      return { ...last, status: "error", message: "That didn't reach the site, so nobody was added. Try again." };
    }
  }, start);
  useEffect(() => {
    if (state.status === "checked") result.current?.focus();
  }, [state]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => send(data));
  };
  const changed = list.trim() !== state.text.trim();
  const good = state.lines.filter((l) => !l.problems.length).length;
  const here = state.lines.filter((l) => l.here).length;
  const bad = state.lines.length - good - here;
  const ready = state.lines.length > 0 && !changed && good > 0;
  const rank = (l: RosterState["lines"][number]) => (l.here ? 2 : l.problems.length ? 0 : 1);
  const name = (slug: string) => domains.find((d) => d.value === slug)?.label;

  return (
    <form onSubmit={submit} className={styles.roster} aria-busy={busy}>
      <Panel title="The list" line="One person a line, in this order: name, email, domain, year, title. Year and title can be empty.">
        <pre className={styles.sample} aria-label="Example lines"><span>Full name, 2300000@kiit.ac.in, Web, 2</span><span>Full name, 2300001@kiit.ac.in, UI/UX, 3, Design lead</span></pre>
        <div className={field.field}>
          <label htmlFor="roster-list">Paste it here</label>
          <textarea id="roster-list" name="list" rows={10} value={list} onChange={(e) => setList(e.target.value)} spellCheck={false} autoCapitalize="none" autoCorrect="off" aria-describedby="roster-said" />
        </div>
        <div className={styles.end}>
          <Button type="submit" name="then" value="check" look={ready ? "clear" : "solid"} aria-disabled={busy || undefined}>{busy ? "Working" : "Check the list"}</Button>
          <p id="roster-said" role="status" data-bad={state.status === "error" || (state.status === "checked" && state.message) ? "" : undefined}>{busy ? "" : state.message}</p>
        </div>
      </Panel>
      {state.lines.length > 0 && (
        <div ref={result} tabIndex={-1} className={`${styles.roster} ${changed ? styles.old : ""}`} aria-label="What the site understood" role="group">
          <FactRow>
            <Fact value={good}>ready to add</Fact>
            {bad > 0 && <Fact value={bad}>to fix</Fact>}
            {here > 0 && <Fact value={here}>already on the team</Fact>}
          </FactRow>
          {state.over > 0 && <Note tone="bad">The list is long, so {state.over} lines at the end weren&apos;t read. They stay in the box for the next round.</Note>}
          <DataTable
            caption="What the site understood"
            rows={[...state.lines].sort((a, b) => rank(a) - rank(b) || a.line - b.line)}
            rowKey={(l) => String(l.line)}
            columns={[
              { head: "Name", cell: (l) => l.name || "No name" },
              { head: "Check", cell: (l) => l.here ? <Status>Already here</Status> : l.problems.length ? <div className={styles.problem}><Status tone="bad">Fix line {l.line}</Status>{l.problems.map((p) => <p key={p}>{p}</p>)}</div> : l.note ? <div className={styles.problem}><Status tone="good">Ready</Status><p>{l.note}</p></div> : <Status tone="good">Ready</Status>, width: "32%" },
              { head: "Email", cell: (l) => l.email, loose: true },
              { head: "Domain", cell: (l) => name(l.domain) },
              { head: "Year", cell: (l) => l.year },
              { head: "Title", cell: (l) => l.title },
            ]}
            empty={null}
          />
        </div>
      )}
      {state.lines.length > 0 && (
        <div className={styles.end}>
          {changed ? <p>You&apos;ve changed the list. Check it again before adding anyone.</p> : good > 0 && (
            <>
              <Button type="submit" name="then" value="save" aria-disabled={busy || undefined}>{busy ? "Adding" : good === 1 ? "Add 1 person" : `Add ${good} people`}</Button>
              <span>{bad ? "The lines to fix stay in the box. " : ""}Everyone joins as a member. The president or vice president gives out access on each person&apos;s page.</span>
            </>
          )}
        </div>
      )}
    </form>
  );
}
