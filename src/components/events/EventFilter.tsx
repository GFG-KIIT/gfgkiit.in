"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import type { EventKind } from "@/lib/content";
import { kinds } from "./time";
import s from "./events.module.css";

export type Item = { slug: string; kind: EventKind; year: number; /** Called off. */ off?: boolean; node: ReactNode };
type Lists = { upcoming: Item[]; past: Item[]; instagram?: string };

/** Reads ?kind= from the address, so a filtered list can be shared. */
export function FilteredEvents(lists: Lists) {
  const asked = useSearchParams().get("kind");
  return <EventLists {...lists} kind={asked && Object.hasOwn(kinds, asked) ? (asked as EventKind) : undefined} />;
}

/** The lists arrive already rendered by the server; this only decides which ones to show. */
export function EventLists({ upcoming, past, instagram, kind }: Lists & { kind?: EventKind }) {
  const all = [...upcoming, ...past];
  const present = (Object.keys(kinds) as EventKind[]).filter((k) => all.some((i) => i.kind === k));
  const pick = (k?: EventKind) => window.history.replaceState(null, "", k ? `?kind=${k}` : window.location.pathname);
  const next = kind ? upcoming.filter((i) => i.kind === kind) : upcoming;
  const done = kind ? past.filter((i) => i.kind === kind) : past;

  const years = [...new Set(done.map((i) => i.year))];

  return (
    <>
      <section className={`studio wrap ${s.upcoming}`} id="upcoming" aria-label="Upcoming events">
        {present.length > 1 && (
          <div className={s.filter} role="group" aria-label="Show">
            {[undefined, ...present].map((k) => (
              <button key={k ?? "all"} type="button" aria-pressed={k === kind} onClick={() => pick(k)}>
                {k ? kinds[k][1] : "Everything"} <span>{k ? all.filter((i) => i.kind === k).length : all.length}</span>
              </button>
            ))}
          </div>
        )}
        <p className="sr-only" role="status">{next.filter((i) => !i.off).length} coming up, {done.length} finished</p>
        {next.length > 0 ? (
          <ol className={s.tickets}>{next.map((i) => <li key={i.slug}>{i.node}</li>)}</ol>
        ) : (
          <div className={s.none}>
            <h2 className="t-title">{kind ? `No ${kinds[kind][1].toLowerCase()} on the calendar.` : "The next ticket isn't printed yet."}</h2>
            <p className="t-lead">
              A new ticket gets printed here as soon as a date is fixed.{" "}
              {instagram && <>It goes up on <a href={instagram} target="_blank" rel="noopener">Instagram</a> first.</>}
            </p>
          </div>
        )}
      </section>
      {done.length > 0 && (
        <section className={`on-paper ${s.pastSection}`} id="past">
          <div className={`wrap ${s.pastGrid}`}>
            <div>
              <h2 className="t-title">Used tickets</h2>
              <p>Each stub opens that event&apos;s memories.</p>
            </div>
            <div className={s.pastList}>
              {years.map((year) => (
                <section key={year} aria-labelledby={`held-${year}`}>
                  <h3 id={`held-${year}`} className="t-item">{year}</h3>
                  <ol>{done.filter((i) => i.year === year).map((i) => <li key={i.slug}>{i.node}</li>)}</ol>
                </section>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
