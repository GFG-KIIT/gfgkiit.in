"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { BotCheck } from "@/components/contact/BotCheck";
import { useSend } from "@/components/contact/useSend";
import { LeaveLine } from "@/components/pass/PassForms";
import { Button, ButtonLink, Field, SelectField } from "@/components/site/ui";
import { firstName } from "@/lib/account";
import { type FormState, idle } from "@/lib/forms";
import { teamOptions, years } from "./options";
import { rsvp } from "./rsvp";
import ticket from "./ticket.module.css";
import s from "./rsvp.module.css";

/** What's printed on the stub, whoever is looking. */
export type Printed = { slug: string; title: string; when: string; until?: string; venue: string };
/** demo: no database. person: signed in, so we only ask what we don't know. */
export type Who =
  | { kind: "demo" }
  | { kind: "person"; /** Whose page this is, so a tab left open never books for the next person here. */ me: string; name: string; askYear: boolean; year?: string; branch?: string; /** Had an RSVP here that was cancelled, by them or by the team. */ cancelled: boolean };
export type Place = { code: string; name: string; status: "going" | "waitlist"; checkedIn: boolean; mailOn: boolean; calendar: boolean; qr: ReactNode };
type Props = { printed: Printed; who: Who; place?: Place | null; left?: number | null; seats?: number | null; team: boolean; email: string };

const lost = (values: FormState["values"]): FormState => ({ status: "failed", errors: { form: "We couldn't reach the site, so we can't tell if that went through. Check your connection and send it again. You won't be booked twice." }, values });

/** The form is the ticket. Getting a place tears off the stub, and the code is printed on it. */
export function RsvpTicket({ printed, who, place, left = null, seats, team, email }: Props) {
  const { slug, title, when, until, venue } = printed;
  const form = useRef<HTMLFormElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState("");
  const { state, pending, form: sending } = useSend(rsvp, idle, lost, form);
  const { errors, values } = state;
  const demo = state.status === "demo";
  const answered = Boolean(place) || demo;
  const torn = place?.status === "going" || demo;
  const full = left === 0;
  const name = place?.name ?? (who.kind === "person" ? who.name : typed.trim() || values.name);

  // The stub prints the name as it's typed, also when that was before the page woke up.
  useEffect(() => {
    const early = form.current && new FormData(form.current).get("name");
    if (early) setTyped(String(early));
  }, []);
  useEffect(() => {
    if (state.status === "invalid") form.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
    if (state.status !== "idle" && answered) result.current?.focus();
  }, [state, answered]);

  return (
    <div className={`${ticket.ticket} ${s.ticket}`} data-torn={torn ? "" : undefined} data-now={state.status === "idle" ? undefined : ""}>
      <div className={`${ticket.body} ${s.body}`}>
        <form ref={form} {...sending} inert={answered} className={s.form} onInput={(e) => e.target instanceof HTMLInputElement && e.target.name === "name" && setTyped(e.target.value)}>
          <input type="hidden" name="event" value={slug} />
          {who.kind === "person" && <input type="hidden" name="me" value={who.me} />}
          {who.kind === "person" ? (
            <p className={s.going}>{who.cancelled ? "Your RSVP was cancelled. Want a seat after all" : "You're signed in"}, <b>{firstName(who.name)}</b>{who.cancelled ? "?" : `, so there's ${team || who.askYear ? "not much" : "one thing"} to fill in.`}</p>
          ) : (
            <>
              <Field label="Your name" name="name" autoComplete="name" maxLength={80} required defaultValue={values.name} error={errors.name} />
              <Field label="KIIT email" name="email" type="email" inputMode="email" autoComplete="email" maxLength={120} required defaultValue={values.email} error={errors.email} hint="The one ending in kiit.ac.in" />
            </>
          )}
          {(who.kind !== "person" || who.askYear) && (
            <SelectField key={`y${values.year}`} label="Year" name="year" required defaultValue={values.year ?? (who.kind === "person" ? who.year : undefined) ?? ""} error={errors.year}>
              <option value="" disabled>Pick one</option>
              {years.map((y) => <option key={y}>{y}</option>)}
            </SelectField>
          )}
          <Field label="Branch" name="branch" maxLength={60} required defaultValue={values.branch ?? (who.kind === "person" ? who.branch : undefined)} error={errors.branch} hint="Whatever your ID card says" />
          {team && (
            <SelectField key={`t${values.team}`} label="Team" name="team" required defaultValue={values.team ?? ""} error={errors.team}>
              <option value="" disabled>Pick one</option>
              {teamOptions.map((t) => <option key={t}>{t}</option>)}
            </SelectField>
          )}
          {who.kind !== "person" && <BotCheck siteKey={null} state={state} />}
          {who.kind !== "demo" && <p className={s.going}>Book only if you&apos;re coming. Once a seat is yours, you can&apos;t give it back.</p>}
          <div className={s.send}>
            <Button type="submit" aria-disabled={pending}>{pending ? "Sending…" : full ? "Join the waitlist" : "RSVP"}</Button>
            {left !== null && <SeatsLeft left={left} seats={seats} />}
            <p role="alert" className={s.bad}>{errors.form}</p>
          </div>
          {who.kind !== "demo" && (
            <p className={`t-small ${s.why}`}>
              Only the team running this event sees your KIIT email and your answers, and they&apos;re cleared six months after it.
            </p>
          )}
        </form>
        {answered && (
          <div ref={result} tabIndex={-1} className={s.result}>
            {place ? <Booked place={place} slug={slug} /> : (
              <>
                <h3 className="t-title">Nice form. We didn&apos;t save it.</h3>
                <p className="t-lead">This site is still a demo, so you don&apos;t have a seat at {title} yet. For a real one, email us.</p>
                <a className={s.mail} href={`mailto:${email}?subject=${encodeURIComponent(`RSVP: ${title}`)}`}>{email}</a>
              </>
            )}
          </div>
        )}
      </div>
      <Stub {...{ title, when, until, venue }} name={name} blank="your name here" qr={place?.status === "going" ? place.qr : undefined} top={place?.status === "waitlist" ? "Waiting for a seat" : "Admit one"}>
        {demo && <p className={s.specimen}>Specimen</p>}
      </Stub>
    </div>
  );
}

function Booked({ place, slug }: { place: Place; slug: string }) {
  const { code, name, checkedIn, mailOn, calendar } = place;
  if (place.status === "waitlist") return (
    <>
      <h3 className="t-title">You&apos;re on the waitlist, {firstName(name)}.</h3>
      <p className="t-lead">Every seat is taken. When one frees up, it goes to whoever has waited longest. {mailOn ? "We'll mail you if that's you, and this page will show your code." : "If that's you, this page will show your code, so look in again."}</p>
      <LeaveLine code={code} />
    </>
  );
  return (
    <>
      <h3 className="t-title">{checkedIn ? "You're inside" : "You're in"}, {firstName(name)}.</h3>
      <p className="t-lead">{checkedIn ? "Your pass has been scanned. Enjoy it." : "We scan this code at the door. A phone screen is fine, no need to print it."}</p>
      <div className={s.next}>
        <ButtonLink href={`/pass/${code}`} prefetch={false}>Open your pass</ButtonLink>
        {calendar && <a className={s.text} href={`/events/${slug}/event.ics`} download>Add to calendar</a>}
      </div>
    </>
  );
}

export function SeatsLeft({ left, seats }: { left: number; seats?: number | null }) {
  return <p className={s.seats}>{left === 0 ? "Every seat is taken right now." : seats ? <><b>{left}</b> of {seats} {seats === 1 ? "seat" : "seats"} left</> : "There are seats left."}</p>;
}

export function Stub({ top, name, blank, qr, title, when, until, venue, children }: Omit<Printed, "slug"> & { top: string; name?: string; blank: string; qr?: ReactNode; children?: ReactNode }) {
  return (
    <div className={`${ticket.stub} ${s.stub}`}>
      <p className={s.admit}>
        <span>{top}</span>
        <b data-empty={name ? undefined : ""}>{name || blank}</b>
      </p>
      {qr}
      <p className={s.lines}>
        <b>{title}</b>
        <span>{when}</span>
        {until && <span>till {until}</span>}
        <span>{venue}</span>
      </p>
      {children}
    </div>
  );
}
