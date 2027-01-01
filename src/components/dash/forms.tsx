"use client";
import { unstable_rethrow } from "next/navigation";
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import field from "@/components/site/ui.module.css";
import { failed, idleAction, type Action, type ActionState } from "@/lib/action";
import { fromLocalInput, toLocalInput } from "./helpers";
import { say } from "./notices";
import { Button, type ButtonLook } from "./parts";
import styles from "./dash.module.css";

export type Fields = Record<string, string | number>;
/** Starting values by field name. Pass only what the form shows: all of it is sent to the browser. */
export type Defaults = Record<string, string | number | boolean | readonly string[] | null | undefined>;

/** Names of the DashDateTime fields in a form, so their values can be given the Indian offset on the way out. */
const IST_FIELDS = "_ist";

/**
 * Runs an Action from a form.
 * The submit is sent by hand instead of through React's form action, because React empties a form after every action, even a failed one.
 * A lost connection comes back as a message, not as the error page, so nothing typed is lost.
 */
function useSend(action: Action, done?: (result: ActionState) => unknown) {
  const form = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState<ActionState, FormData>(async (last, data) => {
    let result: ActionState;
    // The browser sends a half-typed date or number as empty, which would pass for "left out on purpose".
    const half = [...(form.current?.elements ?? [])].filter((el) => el instanceof HTMLInputElement).filter((el) => el.validity.badInput);
    try {
      result = half.length
        ? failed("Not sent yet. Check the fields marked in red.", {}, Object.fromEntries(half.map((el) => [el.name, "Finish this, or clear it."])))
        : await action(last, data);
    } catch (error) {
      unstable_rethrow(error); // redirect() and notFound() travel as errors
      result = failed(navigator.onLine ? "Something broke on our side, so this may not have saved. Try again." : "You're offline, so this wasn't sent. Try again when you have a signal.");
    }
    done?.(result);
    return result;
  }, idleAction);
  const send = (data: FormData) => {
    for (const name of data.getAll(IST_FIELDS).map(String)) data.set(name, fromLocalInput(String(data.get(name) ?? "")));
    data.delete(IST_FIELDS);
    dispatch(data);
  };
  useEffect(() => {
    if (state.status === "error") form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => send(data));
  };
  /** Only for a press from before the page woke up: React replays it here, then empties the form. An error would lose what was typed, so that reset is called off. */
  const replay = (data: FormData) => {
    form.current?.addEventListener("reset", (e) => e.preventDefault(), { once: true });
    send(data);
  };
  return { state, pending, form, replay, onSubmit };
}

/** When a button's own row disappears, keyboard and screen reader users would be dropped at the top of the page. */
function useFocusRescue() {
  useEffect(() => () => {
    setTimeout(() => {
      if (document.activeElement === document.body) document.getElementById("main")?.focus({ preventScroll: true });
    });
  }, []);
}

type Ctx = { id: string; errors: ActionState["errors"]; defaults: Defaults; pending: boolean };
const FormContext = createContext<Ctx | null>(null);
function useForm() {
  const ctx = useContext(FormContext);
  if (!ctx) throw new Error("Dash fields and SubmitButton go inside an ActionForm or a ConfirmButton.");
  return ctx;
}
const Hidden = ({ fields }: { fields?: Fields }) => Object.entries(fields ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);

export function ActionForm({ action, submit, sending, fields, seen, defaults = {}, resetOnOk, aloud, also, buttons, children }: {
  action: Action;
  /** The button, as a verb and its object: "Save event". */
  submit?: string;
  /** The button while it runs. */
  sending?: string;
  /** Hidden values, such as an id. Check them again in the action. */
  fields?: Fields;
  /**
   * For something two people may have open at once: a hash of what the form was filled from, sent as `seen`.
   * The action saves only if it still fits, and answers with the new one as data.seen. If it doesn't, data.theirs is shown beside what was typed.
   */
  seen?: string;
  defaults?: Defaults;
  /** Empty the form after it works, for adding several in a row. */
  resetOnOk?: boolean;
  /** Says a good answer at the bottom of the screen instead. For a form with a `key` that changes when it works: it's drawn anew, and an answer inside it would go too. */
  aloud?: boolean;
  /** Beside the submit button, such as a Cancel link. */
  also?: ReactNode;
  /** Replaces the submit button. Use SubmitButton, once per choice. */
  buttons?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  // Kept from the start, because the page can load again around a half-typed form, and that form hasn't seen anything new.
  const [base, setBase] = useState(seen);
  const { state, pending, form, replay, onSubmit } = useSend(action, (result) => {
    if (typeof result.data?.seen === "string") setBase(result.data.seen);
    if (aloud && result.status === "ok") tell(result);
  });
  const theirs = state.data?.theirs;
  useEffect(() => {
    if (resetOnOk && state.status === "ok") form.current?.reset();
  }, [resetOnOk, state, form]);
  return (
    <FormContext value={{ id, errors: state.errors, defaults, pending }}>
      <form ref={form} className={styles.form} action={replay} onSubmit={onSubmit} noValidate aria-busy={pending}>
        <Hidden fields={fields} />
        {base !== undefined && <input type="hidden" name="seen" value={base} />}
        {children}
        {theirs && <div className={styles.theirs}><p>What it says now</p><p>{theirs}</p></div>}
        <div className={styles.formEnd}>
          {buttons ?? <SubmitButton sending={sending}>{submit ?? "Save"}</SubmitButton>}
          {also}
          <p role="status" className={styles.result} data-tone={state.status}>{pending || (aloud && state.status === "ok") ? "" : state.message}</p>
        </div>
      </form>
    </FormContext>
  );
}

/** For a form with two endings: <SubmitButton name="then" value="publish">Save and publish</SubmitButton>. */
export function SubmitButton({ sending = "Saving", children, ...rest }: Omit<ComponentProps<typeof Button>, "type"> & { sending?: string }) {
  const { pending } = useForm();
  // Not `disabled`: that would throw keyboard focus away in the middle of a save.
  return <Button type="submit" aria-disabled={pending || undefined} {...rest}>{pending ? sending : children}</Button>;
}

type Common = { label: string; name: string; hint?: ReactNode; /** Adds "(optional)" to the label. Everything else is taken as required. */ optional?: boolean };
/** Wires one field to its form: a unique id, its starting value, its error and what describes it. */
function useField({ name, hint, optional }: Common) {
  const { id: form, errors, defaults } = useForm();
  const id = `${form}-${name}`;
  const error = errors[name];
  return {
    id,
    error,
    start: defaults[name],
    wire: {
      id,
      name,
      required: !optional,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
    },
  };
}
function Shell({ id, label, hint, optional, error, children }: Omit<Common, "name"> & { id: string; error?: string; children: ReactNode }) {
  return (
    <div className={`${field.field} ${styles.field}`} data-bad={error ? "" : undefined}>
      <label htmlFor={id}>{label}{optional && <span> (optional)</span>}</label>
      {children}
      <Notes id={id} hint={hint} error={error} />
    </div>
  );
}
const Notes = ({ id, hint, error }: { id: string; hint?: ReactNode; error?: string }) => (
  <>
    {hint && <p id={`${id}-hint`} className={field.hint}>{hint}</p>}
    {error && <p id={`${id}-error`} className={field.error}>{error}</p>}
  </>
);
const asText = (v: Defaults[string]) => (Array.isArray(v) ? v.join("\n") : v === null || v === undefined || typeof v === "boolean" ? "" : String(v));

/** Any one-line input. Set `type` for email, tel, url, number, date, time or file. */
export function DashField({ label, name, hint, optional, defaultValue, type, ...rest }: Common & Omit<ComponentProps<"input">, "id" | "name" | "required">) {
  const { id, error, start, wire } = useField({ label, name, hint, optional });
  return (
    <Shell id={id} label={label} hint={hint} optional={optional} error={error}>
      <input type={type} defaultValue={type === "file" ? undefined : (defaultValue ?? asText(start))} {...wire} {...rest} />
    </Shell>
  );
}
export function DashText({ label, name, hint, optional, defaultValue, rows = 5, ...rest }: Common & Omit<ComponentProps<"textarea">, "id" | "name" | "required">) {
  const { id, error, start, wire } = useField({ label, name, hint, optional });
  return <Shell id={id} label={label} hint={hint} optional={optional} error={error}><textarea rows={rows} defaultValue={defaultValue ?? asText(start)} {...wire} {...rest} /></Shell>;
}
/** A short list as plain lines. Read it in the action with toLines(). */
export function DashLines({ hint = "One per line.", rows = 4, ...rest }: Omit<ComponentProps<typeof DashText>, "defaultValue"> & { defaultValue?: string }) {
  return <DashText hint={hint} rows={rows} {...rest} />;
}
export function DashSelect({ label, name, hint, optional, defaultValue, options, pick = "Pick one", ...rest }: Common & { options: readonly (string | { value: string; label: string })[]; /** The words shown before anything is chosen. */ pick?: string } & Omit<ComponentProps<"select">, "id" | "name" | "required" | "children">) {
  const { id, error, start, wire } = useField({ label, name, hint, optional });
  return (
    <Shell id={id} label={label} hint={hint} optional={optional} error={error}>
      <select defaultValue={defaultValue ?? asText(start)} {...wire} {...rest}>
        <option value="">{pick}</option>
        {options.map((o) => (typeof o === "string" ? { value: o, label: o } : o)).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Shell>
  );
}
/** Submits "on" when ticked, and nothing when not. */
export function DashCheck({ label, name, hint, defaultChecked, errorAbove }: Omit<Common, "optional"> & { defaultChecked?: boolean; /** One of a group, whose <FieldError> stands over all of them. */ errorAbove?: boolean }) {
  const { id, error, start, wire } = useField({ label, name, hint, optional: true });
  return (
    <div className={styles.check}>
      <input type="checkbox" defaultChecked={defaultChecked ?? start === true} {...wire} />
      <label htmlFor={id}>{label}</label>
      <Notes id={id} hint={hint} error={errorAbove ? undefined : error} />
    </div>
  );
}
/** One field's error on its own, for a group of checkboxes. */
export function FieldError({ name }: { name: string }) {
  const { id, error } = useField({ label: "", name });
  return <Notes id={id} error={error} />;
}
/** Date and time on an Indian clock, wherever the person is. Submits "2027-01-09T17:30:00+05:30", or "" when left empty. */
export function DashDateTime({ label, name, hint, optional, defaultValue, ...rest }: Common & { /** Any ISO time, with its offset. */ defaultValue?: string } & Omit<ComponentProps<"input">, "id" | "name" | "required" | "type" | "defaultValue">) {
  const { id, error, start, wire } = useField({ label, name, hint, optional });
  return (
    <Shell id={id} label={label} hint={hint} optional={optional} error={error}>
      <input type="datetime-local" defaultValue={toLocalInput(defaultValue ?? asText(start))} {...wire} {...rest} />
      <input type="hidden" name={IST_FIELDS} value={name} />
    </Shell>
  );
}
/** Short fields side by side where there is room. */
export const FieldRow = ({ children }: { children: ReactNode }) => <div className={styles.fieldRow}>{children}</div>;

type Press = ButtonLook & {
  action: Action;
  fields?: Fields;
  /** What this button acts on, for screen readers: "Mark done" in a row about "Print posters". */
  about?: string;
  /** The button while it runs. */
  sending?: string;
};

/** One button, one Action, no questions asked. For things that are easy to undo. The result shows at the bottom of the screen. */
export function InlineAction({ action, fields, about, sending = "Saving", look = "clear", small = true, bad, children }: Press & { children: ReactNode }) {
  const { pending, form, replay, onSubmit } = useSend(action, tell);
  useFocusRescue();
  return (
    <form ref={form} action={replay} onSubmit={onSubmit} className={styles.inline}>
      <Hidden fields={fields} />
      <Button type="submit" look={look} small={small} bad={bad} aria-disabled={pending || undefined}>
        {pending ? sending : children}
        {about && <span className="sr-only">: {about}</span>}
      </Button>
    </form>
  );
}
/** On or off, at once, with no questions asked. The label says what the thing is, and the word beside the switch says how it is now. */
export function Switch({ action, fields, about, on, label, words: [yes, no] }: Pick<Press, "action" | "fields" | "about"> & { on: boolean; label: string; words: readonly [on: string, off: string] }) {
  const { pending, form, replay, onSubmit } = useSend(action, tell);
  useFocusRescue();
  return (
    <form ref={form} action={replay} onSubmit={onSubmit} className={styles.inline}>
      <Hidden fields={fields} />
      <button type="submit" role="switch" aria-checked={on} aria-label={about ? `${label}: ${about}` : label} className={styles.switch} aria-disabled={pending || undefined}>
        <i aria-hidden="true" /><span aria-hidden="true">{pending ? "One second" : on ? yes : no}</span>
      </button>
    </form>
  );
}
const tell = (result: ActionState) => {
  if (result.message) say(result.message, result.status === "error" ? "bad" : "good");
};

type ConfirmProps = Press & {
  /** The button on the page. */
  label: string;
  /** The question, naming the thing: "Cancel Git and GitHub workshop?" */
  title: string;
  /** Exactly what will happen, to whom, and whether it can be undone. */
  what: ReactNode;
  /** The button that does it, as a verb and its object: "Cancel the event". */
  confirm: string;
  /** The way out. */
  keep?: string;
  /** Dash fields to fill in first, such as a reason. */
  children?: ReactNode;
};
/** Asks before doing something hard to undo. Never put it inside an ActionForm: forms can't nest. */
export function ConfirmButton({ label, about, look = "clear", small, bad = true, ...ask }: ConfirmProps) {
  const [open, setOpen] = useState(false);
  useFocusRescue();
  return (
    <>
      <Button look={look} small={small} bad={bad} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {label}
        {about && <span className="sr-only">: {about}</span>}
      </Button>
      {open && <Confirm {...ask} bad={bad} gone={() => setOpen(false)} />}
    </>
  );
}
function Confirm({ action, fields, sending = "Working", title, what, confirm, keep = "Go back", bad, children, gone }: Omit<ConfirmProps, "label" | "about" | "look" | "small"> & { gone: () => void }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const { state, pending, form, replay, onSubmit } = useSend(action, (result) => {
    if (result.status === "error") return;
    dialog.current?.close();
    tell(result);
  });
  useEffect(() => {
    const el = dialog.current;
    if (!el || el.open) return;
    el.showModal();
    el.querySelector<HTMLElement>("[data-keep]")?.focus();
  }, []);
  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-what`} onClose={gone} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <FormContext value={{ id, errors: state.errors, defaults: {}, pending }}>
        <form ref={form} className={styles.form} action={replay} onSubmit={onSubmit} noValidate>
          <h2 id={`${id}-title`}>{title}</h2>
          <div id={`${id}-what`} className={styles.what}>{what}</div>
          <Hidden fields={fields} />
          {children}
          <p role="status" className={styles.result} data-tone={state.status}>{pending ? "" : state.message}</p>
          <div className={styles.dialogEnd}>
            <Button look="clear" data-keep onClick={() => dialog.current?.close()}>{keep}</Button>
            <SubmitButton bad={bad} sending={sending}>{confirm}</SubmitButton>
          </div>
        </form>
      </FormContext>
    </dialog>
  );
}
