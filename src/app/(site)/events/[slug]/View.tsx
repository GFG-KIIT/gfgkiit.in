import { Suspense } from "react";
import { EventJsonLd } from "@/components/events/EventJsonLd";
import s from "@/components/events/events.module.css";
import rsvp from "@/components/events/rsvp.module.css";
import { Hours } from "@/components/events/Ticket";
import { howLong } from "@/components/events/time";
import { MetalSlot } from "@/components/metal/MetalSlot";
import ui from "@/components/site/ui.module.css";
import { type ChapterEvent, formatDay, formatTime, formatWhen, site } from "@/lib/content";
import { closedTitle, MainButton, openTitle, Plain, printed, Rsvp, RsvpLink, RsvpTitle } from "./Rsvp";

/** An event's own page. `preview` is how the team sees it before it's live: all there, with nothing to book. */
export function EventView({ event, closed, preview }: { event: ChapterEvent; closed: boolean; preview?: boolean }) {
  const { until } = printed(event), { precision } = event;
  const long = formatDay(event.startsAt) !== formatDay(event.endsAt);
  const dayOnly = precision === "day" || precision === "month";

  const button = preview ? <RsvpLink /> : <Suspense fallback={!closed && <RsvpLink />}><MainButton slug={event.slug} /></Suspense>;
  const title = preview ? openTitle : event.cancelled ? "Not this time" : <Suspense fallback={closed ? closedTitle : openTitle}><RsvpTitle slug={event.slug} /></Suspense>;
  const form = preview ? <Plain event={event} title="This is a preview"><p className="t-lead">On the live page, people book here.</p></Plain> : (
    <Suspense fallback={
      <Plain event={event} title="Finding your seat…">
        <noscript>
          <p className="t-lead">Signing in and booking need JavaScript, and it&apos;s off in this browser. Turn it on and reload the page, or write to us for a seat.</p>
          <a className={rsvp.mail} href={`mailto:${site.email}?subject=${encodeURIComponent(`RSVP: ${event.title}`)}`}>{site.email}</a>
        </noscript>
      </Plain>
    }>
      <Rsvp event={event} />
    </Suspense>
  );

  return (
    <main id="main">
      <EventJsonLd event={event} />
      <header className={`studio wrap ${s.hero}`}>
        <h1 className="t-hero">{event.title}</h1>
        <p className="t-lead">{event.summary}</p>
        {event.cancelled ? <p className={s.off}>This event is cancelled.</p> : (
          <div className={s.actions}>
            {button}
            {!precision && <a className={`${ui.button} ${ui.clear}`} href={`/events/${event.slug}/event.ics`} download>Add to calendar</a>}
          </div>
        )}
        <MetalSlot shape="ticket" className={s.heroMetal} />
        <dl className={s.facts}>
          <div>
            <dt>When</dt>
            <dd>
              <time dateTime={precision === "month" ? event.startsAt.slice(0, 7) : precision === "day" ? event.startsAt.slice(0, 10) : event.startsAt}>{dayOnly ? formatWhen(event) : formatDay(event.startsAt)}</time>
              <small>{precision === "month" ? "Day to come" : precision === "day" ? "Time to come" : formatTime(event.startsAt)}{until && ` to ${until}`}</small>
            </dd>
          </div>
          {!precision && (
            <div>
              <dt>How long</dt>
              <dd>{howLong(event)}<span className={s.beads}><Hours event={event} /></span></dd>
            </div>
          )}
          <div>
            <dt>Where</dt>
            <dd>{event.venue ?? "Venue to come"}{event.venue && <small>KIIT, {site.place}</small>}</dd>
          </div>
          {event.seats && (
            <div>
              <dt>Room for</dt>
              <dd>{event.seats} {event.seats === 1 ? "person" : "people"}</dd>
            </div>
          )}
        </dl>
      </header>

      <div className="on-paper">
        <div className={`wrap ${s.about}`}>
          <div className={s.story}>{(event.details ?? [event.summary]).map((d) => <p key={d}>{d}</p>)}</div>
          {event.bring && (
            <div className={s.aside}>
              <h2 className="t-item">Bring</h2>
              <ul>{event.bring.map((b) => <li key={b}>{b}</li>)}</ul>
            </div>
          )}
          {event.schedule && (
            <section className={s.order}>
              <h2 className="t-title">Running order</h2>
              <ol>
                {event.schedule.map((stop, i) => (
                  <li key={i}>
                    <time dateTime={stop.at}>{formatTime(stop.at)}{long && <small>{formatDay(stop.at)}</small>}</time>
                    <h3 className="t-item">{stop.title}</h3>
                    <p>{stop.note}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
        <section className={`wrap ${s.rsvp}`} id="rsvp">
          <h2 className="t-title">{title}</h2>
          {form}
        </section>
      </div>
    </main>
  );
}
