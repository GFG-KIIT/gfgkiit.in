"use client";
import { useEffect, useRef, useState } from "react";
import { apply, askToJoin } from "@/app/(site)/join/actions";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { Button, TextField } from "@/components/site/ui";
import type { Domain } from "@/lib/content";
import { News } from "./Buttons";
import { DomainPills } from "./Choice";
import { keep, useKept, type Draft } from "./draft";
import { useSend } from "./form";
import s from "./join.module.css";
import type { Question } from "./words";

type Props = {
  /** The drive. Without one, this asks to be a member. */
  slug?: string;
  /** Whose draft this is, so two people on one computer never see each other’s words. */
  owner: string;
  domains: Domain[];
  questions: Question[];
  /** What was sent before, when this is an edit. */
  sent?: Draft;
  /** Ready to print. A drive has a day it closes. */
  closes?: string;
  note?: string;
  onDone?: () => void;
};

export function Apply(props: Props) {
  const key = `join:${props.slug ?? "-member"}:${props.owner}`;
  const kept = useKept(key);
  return <Form key={kept === undefined ? "first" : "ready"} {...props} draftKey={key} kept={kept ?? undefined} />;
}

const blank: Draft = { domain: "", answers: {} };
function Form({ slug, owner, domains, questions, sent, closes, note, onDone, draftKey, kept }: Props & { draftKey: string; kept?: Draft }) {
  const [draft, setDraft] = useState<Draft>(kept ?? sent ?? blank);
  const [fromDraft, setFromDraft] = useState(Boolean(kept));
  const { state, pending, form } = useSend(slug ? apply : askToJoin, (result) => {
    if (result.status !== "ok") return;
    keep(draftKey, null);
    onDone?.();
  });
  const picked = domains.find((d) => d.slug === draft.domain);
  const change = (next: Draft) => {
    setDraft(next);
    keep(draftKey, next);
  };
  return (
    <div className={s.desk}>
      <form {...form} className={s.sheet}>
        {note && <News as="p" className={s.note}>{note}</News>}
        {fromDraft && (
          <p className={s.note}>
            This is what you typed last time, kept in this browser. Nobody else has seen it.{" "}
            <button type="button" onClick={() => { keep(draftKey, null); setDraft(sent ?? blank); setFromDraft(false); }}>{sent ? "Go back to what you sent" : "Start empty"}</button>
          </p>
        )}
        {slug && <input type="hidden" name="drive" value={slug} />}
        <input type="hidden" name="me" value={owner} />
        <DomainPills domains={domains} picked={picked?.slug ?? ""} onPick={(domain) => change({ ...draft, domain })} error={picked ? undefined : state.errors.domain} />
        {questions.map((q) => {
          const value = draft.answers[q.id] ?? "";
          const left = q.max - value.length;
          const name = `a-${q.id}`;
          return (
            <TextField
              key={q.id}
              label={q.required ? q.label : `${q.label} (optional)`}
              name={name}
              required={q.required}
              rows={q.max > 300 ? 5 : 2}
              value={value}
              onChange={(e) => change({ ...draft, answers: { ...draft.answers, [q.id]: e.target.value } })}
              hint={left < 0 ? undefined : [q.hint, left <= Math.max(60, q.max * 0.2) ? `${left} characters left.` : !q.hint && `Up to ${q.max} characters.`].filter(Boolean).join(" ")}
              error={left < 0 ? `${-left} characters too long. The limit is ${q.max}.` : value.trim() ? undefined : state.errors[name]}
            />
          );
        })}
        <div className={s.send}>
          <Button type="submit" aria-disabled={pending || undefined}>{pending ? "Sending" : onDone ? "Save the changes" : "Send my application"}</Button>
          {sent && onDone && <Button type="button" look="quiet" onClick={onDone}>Keep what I sent</Button>}
          <p>You can change it until {closes ?? "someone has decided"}.</p>
        </div>
        <p role="status" className={s.answer} data-tone={state.status}>{pending ? "" : state.message}</p>
      </form>
      <MetalSlot shape={picked?.slug ?? "steps"} className={s.metal} />
    </div>
  );
}

/** Shows what was sent, and swaps to the form when someone wants to change it. */
export function Editable({ children, ...form }: Props & { children: React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const back = useRef(false);
  useEffect(() => {
    if (!editing && back.current && document.activeElement === document.body) button.current?.focus();
    back.current = editing;
  }, [editing]);
  if (editing) return <Apply {...form} onDone={() => setEditing(false)} />;
  return (
    <div className={s.desk}>
      <div className={s.sheet}>
        {children}
        <div className={s.send}>
          <Button ref={button} type="button" look="clear" onClick={() => setEditing(true)}>Change my answers</Button>
          {form.closes && <p>Open until {form.closes}.</p>}
        </div>
      </div>
      <MetalSlot shape={form.domains.find((d) => d.slug === form.sent?.domain)?.slug ?? "steps"} className={s.metal} />
    </div>
  );
}
