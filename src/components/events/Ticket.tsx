import { Near } from "@/components/site/Near";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { domainName, formatTime, formatWhen, type ChapterEvent } from "@/lib/content";
import { tear } from "./tear";
import { dateParts, hourOfDay, hoursLong, howLong, kinds } from "./time";
import s from "./ticket.module.css";

/** One bead of metal per hour. Beads after dark are dark. */
export function Hours({ event }: { event: ChapterEvent }) {
  const total = Math.min(hoursLong(event), 24);
  const from = hourOfDay(event.startsAt);
  return (
    <span className={s.hours} aria-hidden="true">
      {Array.from({ length: Math.ceil(total) }, (_, i) => {
        const hour = (from + i) % 24;
        return <i key={i} data-night={hour >= 18 || hour < 5 ? "" : undefined} style={{ flexGrow: Math.min(1, total - i) }} />;
      })}
    </span>
  );
}

/** Two pieces of paper with a metal rim, joined along a row of real holes. */
export function TicketShape({ children, stub, className = "", style }: { children: ReactNode; stub: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={`${s.ticket} ${className}`} style={style}>
      <div className={s.body}>{children}</div>
      <div className={s.stub}>{stub}</div>
    </div>
  );
}

/** Cut to length: the longer the event, the longer the ticket. It prints only the times we were given. */
export function UpcomingTicket({ event, closed }: { event: ChapterEvent; /** RSVPs have ended, the event hasn't. */ closed?: boolean }) {
  const { precision, cancelled } = event;
  const { day, month, weekday } = dateParts(event.startsAt);
  const length = precision ? 0.35 : Math.min(hoursLong(event) / 12, 1);
  return (
    <TicketShape
      className={`${s.linked} ${cancelled ? s.off : ""}`}
      style={{ "--length": length } as CSSProperties}
      stub={
        <div className={s.date}>
          <time dateTime={precision === "month" ? event.startsAt.slice(0, 7) : precision === "day" ? event.startsAt.slice(0, 10) : event.startsAt}>
            {precision !== "month" && <><b>{day}</b>{" "}</>}<span>{month}</span>
            <small>{precision === "month" ? "Day to come" : weekday}</small>
          </time>
          {cancelled ? <p className={s.said}>Cancelled</p>
            : closed ? <p className={s.said}>RSVPs closed</p>
            : <Link className={s.go} href={`/events/${event.slug}#rsvp`}>RSVP<span className="sr-only"> for {event.title}</span></Link>}
        </div>
      }
    >
      <h3 className={length > 0.9 ? "t-title" : s.name}>
        <Link href={`/events/${event.slug}`}>{event.title}</Link>
      </h3>
      <p className={s.summary}>{event.summary}</p>
      <p className={s.meta}>
        {[kinds[event.kind][0], domainName(event.domain), event.venue].filter(Boolean).join(", ")}
      </p>
      <div className={s.when}>
        {!precision && <Hours event={event} />}
        <p>
          {precision === "day" || precision === "month" ? <span>Time to come</span> : <span>{formatTime(event.startsAt)}</span>}
          {!precision && <><span>{howLong(event)}</span><span>{formatTime(event.endsAt)}</span></>}
        </p>
      </div>
    </TicketShape>
  );
}

/** Finished, so it's torn. The stub has come away, and it opens that event's memories. */
export function TornTicket({ event, photos }: { event: ChapterEvent; photos: number }) {
  const short = formatWhen(event).replace(/ \d{4}\b/g, "");
  return (
    <article className={`${s.ticket} ${s.torn}`} style={tear(event.slug)}>
      <Near />
      <div className={s.body}>
        <h3 className={s.name}>{event.title}</h3>
        <p className={s.summary}>{event.summary}</p>
        <p className={s.meta}>{kinds[event.kind][0]}{event.venue && `, ${event.venue}`}</p>
      </div>
      <div className={s.stub}>
        <p className={s.held}><time dateTime={event.startsAt.slice(0, event.precision === "month" ? 7 : 10)}>{short}</time></p>
        <p>
          <Link className={s.go} href={`/memories/${event.slug}`}>See the memories<span className="sr-only"> of {event.title}</span></Link>
          <small>{photos ? `${photos} ${photos === 1 ? "photo" : "photos"}` : event.link?.label === "Watch the recording" ? "A recording, no photos yet" : "No photos yet"}</small>
        </p>
      </div>
    </article>
  );
}
