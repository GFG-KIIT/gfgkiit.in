"use client";
import { Check, CircleQuestionMark, Clock, Hourglass, Signpost, Volume2, VolumeX, WifiOff, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Button, Note, Status, say } from "@/components/dash";
import { passCode, type Answer, type Ask, type Found } from "./door";
import { setQuiet, signal, useQuiet, wakeSound, type Signal } from "./signals";
import { useCamera, type CameraState } from "./useCamera";
import styles from "./scanner.module.css";

type Job = { do: "scan"; code: string } | { do: "in"; id: string; name: string } | { do: "undo"; id: string; name: string };
/** Why we never got an answer. Whatever it was, nobody may be waved through on it. */
type Trouble = "offline" | "slow" | "broken" | "signed_out" | "closed";
type Shown = { kind: Exclude<Answer["result"], "undone">; answer?: Answer } | { kind: "lost"; trouble: Trouble; job: Job };

class Refused extends Error { constructor(readonly status: number) { super("refused"); } }
async function post<T>(ask: Ask): Promise<T> {
  const response = await fetch("/dashboard/scan/door", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ask), signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Refused(response.status);
  return response.json() as Promise<T>;
}
function troubleFrom(error: unknown): Trouble {
  if (error instanceof Refused) return error.status === 401 ? "signed_out" : error.status === 403 ? "closed" : "broken";
  return error instanceof DOMException && error.name === "TimeoutError" ? "slow" : "offline";
}
const troubles: Record<Trouble, string> = {
  offline: "There's no connection. Keep them here, find some signal, then try again.",
  slow: "The connection is too slow and no answer came back. Try again before you let them in.",
  broken: "Something broke on our side, so we can't tell if they're checked in. Try again before you let them in.",
  signed_out: "You've been signed out. Sign in again, then scan this pass once more.",
  closed: "This event isn't open for scanning any more, or you can't work this door. Go back to the list of events.",
};

const watchLine = (w: () => void) => { addEventListener("online", w); addEventListener("offline", w); return () => { removeEventListener("online", w); removeEventListener("offline", w); }; };
const useOnline = () => useSyncExternalStore(watchLine, () => navigator.onLine, () => true);

export function Scanner({ event, ...start }: { event: string; inside: number; going: number }) {
  const [counts, setCounts] = useState(start);
  const [shown, setShown] = useState<Shown | null>(null);
  const [checking, setChecking] = useState(false);
  const [last, setLast] = useState<{ id: string; name: string } | null>(null);
  const online = useOnline(), quiet = useQuiet();
  /** True while a pass is being checked or an answer is on screen. */
  const busy = useRef(false);
  const seen = useRef({ text: "", at: 0 });
  /** Passes whose answer never came, and when we first asked. The check-in may have gone through all the same. */
  const unsure = useRef(new Map<string, number>());

  const show = (next: Shown, sound: Signal) => {
    signal(sound);
    setShown(next);
  };
  const run = async (job: Job) => {
    busy.current = true;
    setShown(null);
    setChecking(true);
    const key = job.do === "scan" ? job.code : job.id, asked = Date.now();
    try {
      const { result, ...answer } = await post<Answer>({ event, ...job });
      setCounts({ inside: answer.inside, going: answer.going });
      const first = unsure.current.get(key);
      unsure.current.delete(key);
      if (result === "undone") {
        busy.current = false;
        setLast(null);
        say(`${job.do === "undo" ? job.name : answer.name} is no longer checked in.`);
        return;
      }
      // The try that got no answer is what let them in, so it isn't a pass being used twice.
      const ours = result === "already" && first !== undefined && (answer.secondsAgo ?? Infinity) <= (Date.now() - first) / 1000 + 2;
      const kind = ours ? "ok" : result;
      if (kind === "ok" && answer.id && answer.name) setLast({ id: answer.id, name: answer.name });
      show({ kind, answer: { result, ...answer } }, kind === "ok" ? "yes" : kind === "already" ? "again" : "no");
    } catch (error) {
      const trouble = troubleFrom(error);
      if (job.do === "undo") {
        busy.current = false;
        say(`We couldn't undo that, so ${job.name} may still be checked in. ${trouble === "signed_out" ? "Sign in again." : "Try again."}`, "bad");
        return;
      }
      if (!unsure.current.has(key)) unsure.current.set(key, asked);
      show({ kind: "lost", trouble, job }, "no");
    } finally {
      setChecking(false);
    }
  };
  const next = () => {
    busy.current = false;
    setShown(null);
  };

  const onText = (text: string) => {
    const now = Date.now();
    // The last pass is often still in front of the camera. It counts again once it has been out of sight for three seconds.
    if (seen.current.text === text && now - seen.current.at < 3000) { seen.current.at = now; return; }
    if (busy.current) return;
    seen.current = { text, at: now };
    const code = passCode(text);
    if (code) void run({ do: "scan", code });
    else { busy.current = true; show({ kind: "unknown" }, "no"); }
  };
  const { video, state: camera, start: startCamera } = useCamera(onText);

  return (
    <div className={styles.room} onPointerDown={wakeSound} onKeyDown={wakeSound}>
      <div className={styles.left}>
        {!online && <Note tone="bad">You&apos;re offline. Nobody can be checked in until the connection is back.</Note>}
        <div className={styles.view} data-on={camera === "on" || undefined}>
          <video ref={video} playsInline muted aria-label="What the camera sees" />
          {camera === "on" ? <i aria-hidden="true" /> : <NoPicture state={camera} start={() => { wakeSound(); startCamera(); }} />}
          {checking && <p className={styles.checking} role="status">Checking…</p>}
        </div>
        <div className={styles.under}>
          <p className={styles.count}><strong>{counts.inside}</strong> of {counts.going} checked in</p>
          <Button look="clear" small aria-pressed={!quiet} onClick={() => setQuiet(!quiet)}>
            {quiet ? <VolumeX size={18} aria-hidden="true" /> : <Volume2 size={18} aria-hidden="true" />}Sound {quiet ? "off" : "on"}
          </Button>
        </div>
        {last && (
          <p className={styles.last}>
            <span>Last in: <strong>{last.name}</strong></span>
            <Button look="quiet" small bad onClick={() => void run({ do: "undo", ...last })}>Undo<span className="sr-only"> check-in for {last.name}</span></Button>
          </p>
        )}
      </div>
      <ByName event={event} onPick={(job) => { if (!busy.current) void run(job); }} />
      {shown && <Verdict key={shown.kind === "lost" ? "lost" : "answer"} shown={shown} next={next} again={(job) => void run(job)} />}
    </div>
  );
}

const noPicture: Record<Exclude<CameraState, "on">, { title: string; line: string; button?: string }> = {
  idle: { title: "Ready when you are", line: "Your browser asks for the camera once. Nothing is recorded.", button: "Start the camera" },
  starting: { title: "Starting the camera", line: "If your browser asks, say yes." },
  refused: { title: "The camera is blocked", line: "Tap the icon beside the page's address, allow the camera, then try again. Until then, find people by name.", button: "Try again" },
  none: { title: "No camera here", line: "This device doesn't have one we can use. Find people by name, or open this page on a phone.", button: "Try again" },
  busy: { title: "The camera won't start", line: "Another app may be using it. Close that app, then try again.", button: "Try again" },
  unsupported: { title: "This browser can't use the camera", line: "Open the page in Chrome or Safari, not inside another app. Finding people by name still works." },
  stopped: { title: "The camera stopped", line: "It happens when the phone locks or another app takes over.", button: "Start it again" },
};
function NoPicture({ state, start }: { state: Exclude<CameraState, "on">; start: () => void }) {
  const { title, line, button } = noPicture[state];
  return (
    <div className={styles.off} role="status">
      <h2>{title}</h2>
      <p>{line}</p>
      {button && <Button onClick={start}>{button}</Button>}
    </div>
  );
}

type Look = { title: string; icon: LucideIcon; /** How long it stays, in milliseconds. */ stay: number };
const looks: Record<Exclude<Shown["kind"], "lost">, Look> = {
  ok: { title: "Come in", icon: Check, stay: 1400 },
  already: { title: "Already in", icon: Clock, stay: 4000 },
  waitlist: { title: "On the waitlist", icon: Hourglass, stay: 4000 },
  cancelled: { title: "Cancelled", icon: X, stay: 4000 },
  wrong_event: { title: "Wrong event", icon: Signpost, stay: 4000 },
  unknown: { title: "Not a pass", icon: CircleQuestionMark, stay: 3000 },
};

/** The whole screen is the answer. It moves on by itself, except when we never got one. */
function Verdict({ shown, next, again }: { shown: Shown; next: () => void; again: (job: Job) => void }) {
  const id = useId();
  const box = useRef<HTMLDialogElement>(null);
  const done = useRef(next);
  useEffect(() => { done.current = next; });
  useEffect(() => {
    const el = box.current;
    if (el && !el.open) el.showModal();
    if (shown.kind === "lost") return;
    const timer = setTimeout(() => done.current(), looks[shown.kind].stay);
    return () => clearTimeout(timer);
  }, [shown]);

  if (shown.kind === "lost") {
    const { trouble, job } = shown;
    return (
      <dialog ref={box} className={styles.verdict} data-kind="lost" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} onClose={next}>
        <WifiOff aria-hidden="true" />
        <h2 id={`${id}-t`}>{trouble === "signed_out" || trouble === "closed" ? "Not checked in" : "No answer yet"}</h2>
        {job.do === "in" && <p className={styles.name}>{job.name}</p>}
        <p id={`${id}-d`}>{troubles[trouble]}</p>
        <div className={styles.choices}>
          {trouble === "signed_out" ? <a href="/sign-in?next=/dashboard/scan">Sign in</a> : trouble === "closed" ? <a href="/dashboard/scan?event=pick">See the events</a> : <button type="button" autoFocus onClick={() => again(job)}>Try again</button>}
          <button type="button" onClick={next}>Skip for now</button>
        </div>
      </dialog>
    );
  }
  const { answer: a, kind } = shown, { title, icon: Icon } = looks[kind];
  const line = {
    ok: a?.about,
    already: "This pass has been used before. Ask to see their ID card.",
    waitlist: "They don't have a seat yet.",
    cancelled: "This RSVP was cancelled.",
    wrong_event: a?.other ? `This pass is for ${a.other}.` : "This pass is for a different event.",
    unknown: "This code isn't on our list. Try finding them by name.",
  }[kind];
  return (
    <dialog ref={box} className={styles.verdict} data-kind={kind} aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`} onClose={next} onClick={next}>
      <Icon aria-hidden="true" />
      <h2 id={`${id}-t`}>{title}{kind === "already" && a?.at && `, ${a.at}`}</h2>
      <div id={`${id}-d`}>
        {a?.name && <p className={styles.name}>{a.name}</p>}
        {kind !== "ok" && a?.about && <p>{a.about}</p>}
        <p>{line}</p>
      </div>
      <div className={styles.choices}><button type="button" autoFocus>Next</button></div>
    </dialog>
  );
}

const words: Record<Found["status"], string> = { going: "Going", waitlist: "On the waitlist", cancelled: "Cancelled" };
/** For a flat battery or a cracked screen. A pass code typed or read in by a scanner gun works here too. */
function ByName({ event, onPick }: { event: string; onPick: (job: Job) => void }) {
  const id = useId();
  const [found, setFound] = useState<Found[] | null>(null);
  const [problem, setProblem] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const turn = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const look = (wait: number) => {
    clearTimeout(timer.current);
    const mine = ++turn.current, name = input.current?.value.trim() ?? "";
    if (name.length < 2) { setFound(null); setProblem(""); return; }
    timer.current = setTimeout(async () => {
      const code = passCode(name);
      if (code) { clear(); onPick({ do: "scan", code }); return; }
      try {
        const answer = await post<{ found: Found[] }>({ event, do: "find", name });
        if (mine !== turn.current) return;
        setFound(answer.found);
        setProblem("");
      } catch (error) {
        if (mine !== turn.current) return;
        setFound(null);
        const trouble = troubleFrom(error);
        setProblem(trouble === "signed_out" ? "You've been signed out. Sign in again to search." : trouble === "closed" ? "This event isn't open for scanning any more." : "The search didn't get through. Check the connection and try again.");
      }
    }, wait);
  };
  const clear = () => {
    turn.current++;
    clearTimeout(timer.current);
    if (input.current) input.current.value = "";
    setFound(null);
    setProblem("");
  };
  return (
    <section className={styles.byName}>
      <form role="search" onSubmit={(e) => { e.preventDefault(); look(0); }}>
        <label htmlFor={id}>No pass? Find them by name</label>
        <input id={id} ref={input} type="search" autoComplete="off" autoCapitalize="words" enterKeyHint="search" placeholder="First few letters" onChange={() => look(250)} />
      </form>
      <div role="status">
        {problem && <p className={styles.problem}>{problem}</p>}
        {found && <p className="sr-only">{found.length} found</p>}
        {found?.length === 0 && <p>Nobody by that name has booked. Check the spelling, or that they&apos;re at the right event.</p>}
      </div>
      {found && found.length > 0 && (
        <ul>
          {found.map((f) => (
            <li key={f.id}>
              <p><strong>{f.name}</strong>{f.about && <span>{f.about}</span>}</p>
              {f.in ? <Status tone="good">In at {f.in}</Status>
                : f.status === "going" ? <Button small onClick={() => { clear(); onPick({ do: "in", id: f.id, name: f.name }); }}>Check in<span className="sr-only">: {f.name}</span></Button>
                  : <Status tone={f.status === "waitlist" ? "waiting" : "bad"}>{words[f.status]}</Status>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
