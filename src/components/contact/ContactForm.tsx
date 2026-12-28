"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type InputEvent, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { sendMessage } from "@/app/(site)/contact/actions";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { Button, Field, SelectField, TextField } from "@/components/site/ui";
import { type FormState, idle } from "@/lib/forms";
import { BotCheck } from "./BotCheck";
import styles from "./contact.module.css";
import { Melt } from "./Melt";
import { asMail, findTopic, MESSAGE_MAX, topics, unpicked } from "./topics";
import { useSend } from "./useSend";

type Props = { email: string; domains: string[]; albums: { slug: string; title: string }[]; botKey: string | null };

const lost = (values: FormState["values"]): FormState => ({ status: "failed", errors: { form: "We couldn’t reach the site, so we can’t tell if that arrived. Check your connection and send it again. The same message is only kept once." }, values });

/** Reads ?about= and ?album= after the page is already there, so the form itself is part of the static page. */
function FromLink({ onPick }: { onPick: (slug: string, album: string | null, arriving: boolean) => void }) {
  const query = useSearchParams();
  const slug = findTopic(query.get("about"))?.slug, album = query.get("album");
  const last = useRef<string>(undefined);
  useEffect(() => {
    const link = `${slug} ${album}`;
    if (slug && link !== last.current) onPick(slug, album, last.current === undefined);
    last.current = link;
  }, [slug, album, onPick]);
  return null;
}

export function ContactForm(props: Props) {
  const [round, setRound] = useState(0);
  return <Letter key={round} {...props} onAgain={() => setRound(round + 1)} />;
}

function Letter({ email, domains, albums, botKey, onAgain }: Props & { onAgain: () => void }) {
  const form = useRef<HTMLFormElement>(null);
  const { state, pending, form: sending } = useSend(sendMessage, idle, lost, form);
  const [about, setAbout] = useState(state.values.about ?? "");
  const [message, setMessage] = useState(state.values.message ?? "");
  const [album, setAlbum] = useState(state.values.album ?? "");
  const fromLink = useCallback((slug: string, wanted: string | null, arriving: boolean) => {
    // Whoever picked a topic before the page woke up meant it more than the link did.
    const picked = arriving && form.current && new FormData(form.current).get("about");
    if (picked && picked !== slug) return;
    setAbout(slug);
    const title = albums.find((a) => a.slug === wanted)?.title;
    if (title) setAlbum(title);
  }, [albums]);
  const { message: ask, hint, extra, aside } = findTopic(about) ?? unpicked;
  const { values } = state;
  // A problem stops being shown once its field is touched again.
  const [touched, setTouched] = useState<{ since: FormState; names: string[] }>({ since: idle, names: [] });
  const errors = Object.fromEntries(Object.entries(state.errors).filter(([name]) => touched.since !== state || !touched.names.includes(name)));
  const done = state.status === "demo" || state.status === "saved";

  // On a slow connection people pick and type before the page wakes up. Keep what they did.
  useEffect(() => {
    if (!form.current) return;
    const early = new FormData(form.current);
    if (early.get("about")) setAbout(String(early.get("about")));
    if (early.get("message")) setMessage(String(early.get("message")));
  }, []);
  useEffect(() => {
    if (state.status !== "invalid") return;
    const first = form.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    (first?.matches("fieldset") ? first.querySelector("input") : first)?.focus();
  }, [state]);

  const touch = (e: InputEvent<HTMLFormElement>) => {
    const { name } = e.target as HTMLInputElement;
    if (errors[name]) setTouched({ since: state, names: [...(touched.since === state ? touched.names : []), name] });
  };

  return (
    <div className={styles.desk}>
      <Suspense fallback={null}><FromLink onPick={fromLink} /></Suspense>
      <div className={styles.sheet}>
        {done ? <Receipt state={state} email={email} onAgain={onAgain} /> : (
          <form ref={form} {...sending} onInput={touch}>
            <fieldset role="radiogroup" className={styles.topics} aria-invalid={errors.about ? true : undefined} aria-describedby={errors.about ? "about-note" : undefined}>
              <legend>What’s it about?</legend>
              {topics.map(({ slug, label }) => (
                <label key={slug}>
                  <input type="radio" name="about" value={slug} checked={about === slug} onChange={() => setAbout(slug)} required />
                  <span>{label}</span>
                </label>
              ))}
              {errors.about && <p id="about-note" className={styles.problem}>{errors.about}</p>}
            </fieldset>
            <div className={styles.pair}>
              <Field label="Your name" name="name" autoComplete="name" required error={errors.name} defaultValue={values.name} />
              <Field label="Your email" name="email" type="email" autoComplete="email" required hint="Only so we can answer." error={errors.email} defaultValue={values.email} />
            </div>
            {extra?.pick === "album" && (
              <SelectField label={`${extra.label} (optional)`} name={extra.name} error={errors[extra.name]} value={album} onChange={(e) => setAlbum(e.target.value)}>
                <option value="">Not sure</option>
                {albums.map((a) => <option key={a.slug}>{a.title}</option>)}
              </SelectField>
            )}
            {extra && extra.pick !== "album" && (extra.pick ? (
              <SelectField key={extra.name} label={`${extra.label} (optional)`} name={extra.name} error={errors[extra.name]} defaultValue={values[extra.name] ?? ""}>
                <option value="">Not sure yet</option>
                {domains.map((d) => <option key={d}>{d}</option>)}
              </SelectField>
            ) : (
              <Field key={extra.name} label={`${extra.label} (optional)`} name={extra.name} hint={extra.hint} error={errors[extra.name]} defaultValue={values[extra.name]} />
            ))}
            <TextField label={ask} name="message" hint={message.length > MESSAGE_MAX - 200 ? `${message.length} of ${MESSAGE_MAX} characters.` : hint} required error={errors.message} value={message} onChange={(e) => setMessage(e.target.value)} />
            <BotCheck siteKey={botKey} state={state} />
            {state.status === "failed" && (
              <p role="alert" className={styles.problem}>
                {state.errors.form} Your words are still here. You can also <a href={asMail(email, values)}>send it from your own mail</a>.
              </p>
            )}
            <div className={styles.send}>
              <Button type="submit" aria-disabled={pending}>{pending ? "Sending…" : "Send message"}</Button>
              {aside && <p className="t-small">{aside.text} <Link href={aside.href}>{aside.link}</Link></p>}
            </div>
          </form>
        )}
      </div>
      <div className={styles.room}>
        <MetalSlot shape="envelope" className={styles.metal} />
        <Melt text={message} poured={state.status === "saved"} />
      </div>
    </div>
  );
}

function Receipt({ state: { status, values }, email, onAgain }: { state: FormState; email: string; onAgain: () => void }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const sent = status === "saved";
  return (
    <div className={styles.receipt}>
      <h2 ref={title} tabIndex={-1} className="t-title">{sent ? `Got it, ${values.name}.` : "This was a demo. Nothing was sent."}</h2>
      <p className="t-lead">
        {sent
          ? <>Your message is in the team’s inbox. The answer will go to <b>{values.email}</b>.</>
          : "The form works, but it isn’t connected to our inbox yet. Your message is ready to go from your own mail instead."}
      </p>
      <blockquote>{values.message}</blockquote>
      <div className={styles.send}>
        {!sent && <a className={styles.mail} href={asMail(email, values)}>Open it in my mail app</a>}
        <Button look="quiet" onClick={onAgain}>Write another</Button>
      </div>
      {!sent && <p className="t-small">No mail app? Copy the text above and send it to <a href={`mailto:${email}`}>{email}</a>.</p>}
    </div>
  );
}
