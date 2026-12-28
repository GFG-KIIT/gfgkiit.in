"use client";
import { startTransition, useActionState, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { handOver } from "@/app/dashboard/handover/actions";
import { Button, Note, Panel, Status } from "@/components/dash";
import field from "@/components/site/ui.module.css";
import { failed, idleAction, type ActionState } from "@/lib/action";
import styles from "./handover.module.css";
import { NextSteps } from "./NextSteps";

export type HandoverPerson = { id: string; name: string; /** "Web, 3rd year, Web lead" */ about: string; /** On the team now, so they can leave it. */ approved: boolean; /** Has a title or access above member, and will lose it. */ role: boolean; /** Why they can't be president yet. */ notReady: string | null; fourth: boolean };

const titles = ["Name the new year", "Choose the new president", "Tick who is leaving", "Check it, then hand over"];

export function HandoverForm({ people, me, used, needsOld, email }: { people: HandoverPerson[]; me: string; /** Names of years that exist already. */ used: string[]; /** No year has been opened on the site yet. */ needsOld: boolean; email: string }) {
  const id = useId();
  const [step, setStep] = useState(0);
  const [year, setYear] = useState("");
  const [old, setOld] = useState("");
  const [president, setPresident] = useState("");
  const [leaving, setLeaving] = useState<string[]>(() => people.filter((p) => p.approved && p.fourth).map((p) => p.id));
  const [problem, setProblem] = useState<{ at: "year" | "old" | "president"; text: string } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const [state, send, busy] = useActionState<ActionState, FormData>(async (last, data) => {
    try {
      return await handOver(last, data);
    } catch {
      return failed("We lost the connection, so we can't tell if it went through. Reload the page: if it still opens, nothing changed.");
    }
  }, idleAction);
  const done = state.status === "ok";
  const seen = useRef(false);
  useEffect(() => {
    if (seen.current) top.current?.focus();
    seen.current = true;
  }, [step, done]);

  const chosen = people.find((p) => p.id === president);
  const going = people.filter((p) => p.approved && leaving.includes(p.id) && p.id !== president);
  const losing = people.filter((p) => p.approved && p.role && p.id !== president && !going.includes(p));
  const staying = people.filter((p) => p.approved).length - going.length;

  const next = () => {
    const taken = (name: string) => used.some((u) => u.toLowerCase() === name.trim().toLowerCase());
    const bad = (name: string) => (name.trim().length < 4 || name.trim().length > 20 ? "Use 4 to 20 characters, such as 2027-28." : taken(name) ? "There's already a year with that name." : null);
    if (step === 0) {
      const wrongOld = needsOld ? bad(old) : null, wrong = bad(year) ?? (needsOld && old.trim().toLowerCase() === year.trim().toLowerCase() ? "The two years need different names." : null);
      if (wrongOld) return setProblem({ at: "old", text: wrongOld });
      if (wrong) return setProblem({ at: "year", text: wrong });
    }
    if (step === 1 && !chosen) return setProblem({ at: "president", text: "Pick who takes over." });
    setProblem(null);
    setStep(step + 1);
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (step < 3) return next();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    data.set("year", year.trim());
    data.set("old", needsOld ? old.trim() : "");
    data.set("president", president);
    data.set("leaving", going.map((p) => p.id).join());
    startTransition(() => send(data));
  };

  if (done) {
    const now = state.data?.now;
    return (
      <div ref={top} tabIndex={-1} className={styles.stage}>
        <Panel title={`${year.trim()} has begun`} line={now === "president" ? "You're still president." : `${chosen?.name} is president now. ${now === "alumni" ? "You're alumni, so the dashboard has closed for you." : "You're a member now, so most rooms have closed for you."} Read this before you go: you can't come back to this page.`}>
          <NextSteps email={email} />
          {/* A full page load, so the menu catches up with the new access. */}
          <div><a className={styles.leave} href={now === "alumni" ? "/me" : "/dashboard"}>{now === "alumni" ? "Go to your page" : "Go to the dashboard"}</a></div>
        </Panel>
      </div>
    );
  }
  const typed = (at: "year" | "old", label: string, value: string, set: (v: string) => void, hint: string) => (
    <div className={field.field} data-bad={problem?.at === at ? "" : undefined}>
      <label htmlFor={`${id}-${at}`}>{label}</label>
      <input id={`${id}-${at}`} value={value} maxLength={20} autoComplete="off" onChange={(e) => set(e.target.value)} aria-invalid={problem?.at === at || undefined} aria-describedby={`${id}-${at}-note`} />
      <p id={`${id}-${at}-note`} className={problem?.at === at ? field.error : field.hint}>{problem?.at === at ? problem.text : hint}</p>
    </div>
  );
  const names = (list: HandoverPerson[]) => <ul className={styles.names}>{list.map((p) => <li key={p.id}>{p.name} <span>{p.about}</span></li>)}</ul>;

  return (
    <form onSubmit={submit} noValidate aria-busy={busy}>
      <div ref={top} tabIndex={-1} className={styles.stage}>
        <Panel title={titles[step]} line={`Step ${step + 1} of 4. ${["Nothing changes until the last step.", "They must be approved and have signed in once, or nobody could get back in.", "4th years are ticked already. Whoever you leave out stays, and moves up a year.", "This changes everyone at once, and there's no undo."][step]}`}>
          {step === 0 && (
            <div className={styles.short}>
              {needsOld && typed("old", "What is the year that's ending called?", old, setOld, "The site hasn't had a handover yet. This year's team is saved under this name.")}
              {typed("year", "What is the new year called?", year, setYear, "Such as 2027-28.")}
            </div>
          )}
          {step === 1 && (
            <>
              <People people={people} label="Find someone" empty="Nobody matches that.">
                {(p) => (
                  <label key={p.id} data-off={p.notReady ? "" : undefined}>
                    <input type="radio" name="president-choice" checked={president === p.id} disabled={Boolean(p.notReady)} onChange={() => { setPresident(p.id); setProblem(null); }} />
                    <span><strong>{p.name}{p.id === me && " (you)"}</strong><span>{p.about}</span></span>
                    {p.notReady && <Status>{p.notReady}</Status>}
                  </label>
                )}
              </People>
              {problem?.at === "president" && <p role="alert" className={field.error}>{problem.text}</p>}
            </>
          )}
          {step === 2 && (
            <>
              <People people={people.filter((p) => p.approved)} label="Find someone" empty="Nobody matches that.">
                {(p) => (
                  <label key={p.id} data-off={p.id === president ? "" : undefined}>
                    <input type="checkbox" checked={p.id !== president && leaving.includes(p.id)} disabled={p.id === president} onChange={(e) => setLeaving((list) => (e.target.checked ? [...list, p.id] : list.filter((x) => x !== p.id)))} />
                    <span><strong>{p.name}{p.id === me && " (you)"}</strong><span>{p.about}</span></span>
                    {p.id === president && <Status tone="good">New president</Status>}
                  </label>
                )}
              </People>
              <p role="status">{going.length === 0 ? "Nobody is leaving." : `${going.length} ${going.length === 1 ? "person is" : "people are"} leaving.`}</p>
            </>
          )}
          {step === 3 && (
            <>
              <dl className={styles.review}>
                <div><dt>New year</dt><dd>{year.trim()}{needsOld && <span> after {old.trim()}</span>}</dd></div>
                <div><dt>New president</dt><dd>{chosen?.name} <span>{chosen?.about}</span></dd></div>
                <div><dt>Become alumni, {going.length}</dt><dd>{going.length ? names(going) : "Nobody"}</dd></div>
                <div><dt>Stay, but lose their title or access, {losing.length}</dt><dd>{losing.length ? names(losing) : "Nobody"}</dd></div>
                <div><dt>On the team afterwards</dt><dd>{staying} {staying === 1 ? "person" : "people"}, each a year up. 4th years stay in 4th year.</dd></div>
              </dl>
              {president !== me && <Note tone="bad">{going.some((p) => p.id === me) ? "You're on the leaving list, so the dashboard closes for you straight away." : "You become a member straight away. Only the new president can change that."}</Note>}
              <div className={`${field.field} ${styles.short}`} data-bad={state.errors.confirm ? "" : undefined}>
                <label htmlFor={`${id}-confirm`}>Type {year.trim()} to confirm</label>
                <input id={`${id}-confirm`} name="confirm" autoComplete="off" aria-invalid={state.errors.confirm ? true : undefined} aria-describedby={`${id}-confirm-note`} />
                <p id={`${id}-confirm-note`} className={state.errors.confirm ? field.error : field.hint}>{state.errors.confirm ?? "Exactly as it's written here."}</p>
              </div>
            </>
          )}
          <div className={styles.end}>
            {step < 3 ? <Button type="submit">Next</Button> : <Button type="submit" bad aria-disabled={busy || undefined}>{busy ? "Handing over" : `Hand over to ${chosen?.name}`}</Button>}
            {step > 0 && !busy && <Button look="clear" onClick={() => { setProblem(null); setStep(step - 1); }}>Back</Button>}
            <p role="status" className={field.error}>{step === 3 && !busy && state.status === "error" ? state.message : ""}</p>
          </div>
        </Panel>
      </div>
    </form>
  );
}

/** A long list in a box of its own, with a filter once it needs one. */
function People({ people, label, empty, children }: { people: HandoverPerson[]; label: string; empty: string; children: (p: HandoverPerson) => ReactNode }) {
  const id = useId();
  const [q, setQ] = useState("");
  const words = q.trim().toLowerCase();
  const shown = people.filter((p) => `${p.name} ${p.about}`.toLowerCase().includes(words));
  return (
    <div className={styles.pick}>
      {people.length > 8 && (
        <div className={field.field}>
          <label htmlFor={id}>{label}</label>
          <input id={id} type="search" value={q} autoComplete="off" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
        </div>
      )}
      <div className={styles.people} role="group" aria-label="People">{shown.length ? shown.map(children) : <p>{empty}</p>}</div>
    </div>
  );
}
