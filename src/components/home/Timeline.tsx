import Link from "next/link";
import { Clock } from "@/components/events/Clock";
import { monthsSince, yearOf } from "@/components/events/time";
import { ButtonLink } from "@/components/site/ui";
import { dateAttribute, formatNext, formatWhen, site, type ChapterEvent } from "@/lib/content";
import s from "./timeline.module.css";

/** Every finished event on one clock, oldest first. `next` is the soonest upcoming one, if there is one, and `open` says it still takes RSVPs. */
export function Timeline({ past, next, open }: { past: ChapterEvent[]; next?: ChapterEvent; open?: boolean }) {
  const events = [...past].reverse();
  const year = events[0] && yearOf(events[0].startsAt);
  const instagram = site.socials.find((x) => x.label === "Instagram")!;
  return (
    <section id="timeline" className={`on-ink ${s.section}`} aria-labelledby="timeline-title">
      {year ? (
        <div className={`wrap ${s.grid}`}>
          <div className={s.intro}>
            <h2 id="timeline-title" className="t-title">Our clock started in {year}</h2>
            <p className="t-lead">One turn is one year. Scroll, and it runs through everything we&apos;ve held.{events.some((e) => e.precision === "year") && " Where we give only a year, the stops are just spaced out around it."}</p>
          </div>
          {/* The clock is drawn at the first stop and stays readable if its script never runs. */}
          <div className={s.clock}>
            <Clock months={events.map((e) => monthsSince(year, e))} year={year} list="held" />
          </div>
          <ol id="held" className={s.stops}>
            {events.map((e) => (
              <li key={e.slug}>
                <time dateTime={dateAttribute(e)}>{formatWhen(e)}</time>
                <h3><Link href={`/memories/${e.slug}`}>{e.title}</Link></h3>
                <p>{e.summary}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className={`wrap ${s.intro} ${s.alone}`}>
          <h2 id="timeline-title" className="t-title">The clock hasn&apos;t started yet</h2>
          <p className="t-lead">Our first event sets it going.</p>
        </div>
      )}
      <div className={`wrap ${s.after}`}>
        {next ? (
          <p className="t-lead">Next is <Link href={`/events/${next.slug}`}>{next.title}</Link>, {formatNext(next)}.</p>
        ) : (
          <p className="t-lead">The next date isn&apos;t set yet. It goes up on <a href={instagram.href} target="_blank" rel="noopener">Instagram</a> first.</p>
        )}
        <ButtonLink look="clear" className={s.see} href={next ? `/events/${next.slug}${open ? "#rsvp" : ""}` : "/events"}>{next ? (open ? "RSVP" : "See the event") : "See all the tickets"}</ButtonLink>
      </div>
    </section>
  );
}
