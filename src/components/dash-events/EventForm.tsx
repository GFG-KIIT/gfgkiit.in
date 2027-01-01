"use client";
import { useRef, useState, type FormEvent } from "react";
import { ActionForm, ButtonLink, DashDateTime, DashField, DashLines, DashSelect, DashText, FieldRow, Note, SubmitButton, type Defaults } from "@/components/dash";
import { kinds } from "@/components/events/time";
import { toLocalInput } from "@/components/dash/helpers";
import type { Action } from "@/lib/action";
import { RunningOrder, type Stop } from "./RunningOrder";
import { slugFrom } from "./slug";
import styles from "./events.module.css";

type Option = { value: string; label: string };
/** How many days from one datetime-local value to another, counting both. */
const daysLong = (starts: string, ends: string) => (Date.parse(ends.slice(0, 10)) - Date.parse(starts.slice(0, 10))) / 864e5 + 1;
const kindOptions = Object.entries(kinds).map(([value, [label]]) => ({ value, label }));

/** Every field on a ticket. Used for a new event, a draft and a published one. */
export function EventForm({ action, id, seen, state, defaults, stops, domains, domain, going = 0, sheets, back }: {
  action: Action;
  id?: string;
  /** What the event looked like when the form opened. */
  seen?: string;
  state: "new" | "draft" | "published";
  defaults: Defaults;
  stops: Stop[];
  /** The choices, for the core team. */
  domains?: Option[];
  /** A lead's own domain, which is fixed. */
  domain?: string;
  /** How many people have a place already. */
  going?: number;
  /** The address a Sheet must be shared with. Null while Sheets aren't switched on. */
  sheets: string | null;
  back: string;
}) {
  const fixed = state === "published";
  const [seats, setSeats] = useState(String(defaults.seats ?? ""));
  const [days, setDays] = useState(() => Math.max(1, daysLong(toLocalInput(String(defaults.starts ?? "")), toLocalInput(String(defaults.ends ?? ""))) || 1, ...stops.map((s) => s.day)));
  // Once somebody has typed their own address, the title stops changing it.
  const ownSlug = useRef(Boolean(defaults.slug));

  const watch = (e: FormEvent<HTMLDivElement>) => {
    const box = e.target as HTMLInputElement, form = box.form;
    if (!form) return;
    const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "";
    if (box.name === "slug") ownSlug.current = Boolean(box.value);
    if (box.name === "title" && !fixed && !ownSlug.current) (form.elements.namedItem("slug") as HTMLInputElement).value = slugFrom(box.value);
    if (box.name === "seats") setSeats(box.value);
    if (box.name === "starts" || box.name === "ends") {
      const long = daysLong(value("starts"), value("ends"));
      // Only grows, so shortening the event never quietly moves a stop to day one. The server says which stops no longer fit.
      if (long > days && long <= 31) setDays(long);
    }
  };
  const short = seats !== "" && Number(seats) > 0 && Number(seats) < going;

  return (
    <ActionForm
      action={action}
      fields={id ? { id } : undefined}
      seen={seen}
      defaults={defaults}
      submit={fixed ? "Save changes" : "Save draft"}
      buttons={state === "new" ? (
        <>
          <SubmitButton name="then" value="draft">Save as a draft</SubmitButton>
          <SubmitButton name="then" value="publish" look="clear" sending="Publishing">Save and go live</SubmitButton>
        </>
      ) : undefined}
      also={<ButtonLink look="quiet" href={back}>{state === "new" ? "Cancel" : "Back to the event"}</ButtonLink>}
    >
      <div className={styles.groups} onInput={watch}>
        <section>
          <h2>The ticket</h2>
          <DashField label="Title" name="title" maxLength={100} autoComplete="off" />
          <FieldRow>
            <DashSelect label="Kind" name="kind" options={kindOptions} />
            {domains
              ? <DashSelect label="Domain" name="domain" options={domains} pick="The whole chapter" optional />
              : <div className={styles.fixed}><p>Domain</p><p>{domain}</p></div>}
          </FieldRow>
          <FieldRow>
            <DashDateTime label="Starts" name="starts" />
            <DashDateTime label="Ends" name="ends" />
          </FieldRow>
          <DashField label="Venue" name="venue" maxLength={120} optional hint="The hall and the campus. Without it, the page says the venue is still to come." />
          <DashText label="Summary" name="summary" maxLength={300} rows={3} hint="One or two lines. It's on the ticket, and in the preview when someone shares the link." />
        </section>

        <section>
          <h2>On its page</h2>
          <DashText label="Details" name="details" rows={6} optional hint="What people will do and who it's for. Every new line starts a new paragraph." />
          <DashLines label="What to bring" name="bring" optional hint="One thing per line, such as a laptop and its charger." />
          <RunningOrder stops={stops} days={days} />
          <FieldRow>
            <DashField label="Link" name="linkHref" type="url" inputMode="url" placeholder="https://" optional hint="A recording, or the problems." />
            <DashField label="Words on the link" name="linkLabel" maxLength={60} optional placeholder="Watch the recording" />
          </FieldRow>
        </section>

        <section>
          <h2>RSVPs</h2>
          <FieldRow>
            <DashField label="Seats" name="seats" type="number" inputMode="numeric" min={1} max={5000} optional hint="Leave it empty for no limit. When it's full, people join a waitlist and move up on their own." />
            <DashDateTime label="RSVPs close" name="closes" optional hint="Leave it empty to keep them open until the event ends." />
          </FieldRow>
          <div role="status" className={styles.warning}>
            {short && (
              <Note>
                {going} {going === 1 ? "person already has a seat and keeps it" : "people already have a seat, and they all keep it"}. With {seats} {seats === "1" ? "seat" : "seats"} you&apos;d be {going - Number(seats)} over, so new RSVPs join the waitlist until enough people cancel.
              </Note>
            )}
          </div>
          <DashField
            label="Google Sheet"
            name="sheet"
            type="url"
            inputMode="url"
            optional
            placeholder="https://docs.google.com/spreadsheets/d/…"
            hint={sheets
              ? <>The RSVP list copies itself into this sheet. Make an empty one, share it with <strong className={styles.address}>{sheets}</strong> as an editor, then paste its address here. Anyone who can open the sheet sees names and emails, so share it with care.</>
              : "Copying RSVPs to a Sheet isn't switched on for this site yet. You can save the address now, but nothing is copied until it is."}
          />
        </section>

        <section>
          <h2>Rarely needed</h2>
          {fixed
            ? <div className={styles.fixed}><p>Address on the site</p><p>/events/{String(defaults.slug)}</p><p>Fixed now, because people already have the link.</p></div>
            : <DashField label="Address on the site" name="slug" maxLength={61} autoCapitalize="none" autoComplete="off" spellCheck={false} hint="The end of the link: /events/your-address. Made from the title, and fixed once the event is published." />}
          <DashSelect
            label="How much of the date is known"
            name="precision"
            optional
            pick="The exact start and end"
            options={[{ value: "start", label: "The start, but not the end" }, { value: "day", label: "Only the day" }, { value: "month", label: "Only the month" }, { value: "year", label: "Only the year, for a past event" }]}
            hint="The site shows only as much as you know. Pick any time for the part you don't."
          />
        </section>
      </div>
    </ActionForm>
  );
}
