import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ticket from "@/components/events/ticket.module.css";
import { getPass, type Pass } from "@/components/pass/live";
import s from "@/components/pass/pass.module.css";
import { CancelPlace, CheckIn } from "@/components/pass/PassForms";
import { Qr } from "@/components/pass/Qr";
import { formatDay, formatEventDate, formatTime, formatWhen } from "@/lib/content";
import { asMe, getMe } from "@/lib/session";

/** Always asked for fresh: a pass is one person's, and it changes at the door. Nothing here may be prerendered or kept. */
export const instant = false;
/** The address is the pass, so it stays out of search engines, and no other site gets it as the referrer. */
export const metadata: Metadata = { title: "Your pass", robots: { index: false, follow: false }, referrer: "same-origin" };

function standing(p: Pass): { line: string; good?: boolean } {
  if (p.calledOff) return { line: "This event is cancelled" };
  if (p.status === "cancelled") return { line: "This RSVP was cancelled" };
  if (p.checkedInAt) return { line: `Checked in, ${formatEventDate(p.checkedInAt)}`, good: true };
  if (p.over) return { line: "This event is over" };
  if (p.status === "waitlist") return { line: "On the waitlist, no seat yet" };
  return { line: "Has a seat", good: true };
}

export default async function PassPage({ params }: PageProps<"/pass/[code]">) {
  const { code } = await params;
  const pass = await getPass(code);
  if (!pass) notFound();
  const me = await getMe();
  const [{ runs, mine }] = me
    ? await asMe((tx) => tx<{ runs: boolean; mine: boolean }[]>`select app.runs_event(${pass.eventId}) as runs, exists (select from rsvps where code = ${code} and person_id = app.me()) as mine`)
    : [{ runs: false, mine: false }];
  const { line, good } = standing(pass);
  const current = !pass.calledOff && !pass.over && pass.status !== "cancelled";
  const works = current && pass.status === "going";
  const door = runs && works && !pass.checkedInAt;

  return (
    <main id="main" className={`studio wrap ${s.page}`} data-door={runs && !mine ? "" : undefined}>
      <h1 className="t-title">{pass.title}</h1>
      {door && (
        <div className={s.checkIn}>
          {/* On a phone the pass itself starts below the button, and nobody should be let in before their name is read. */}
          <div><p className="t-item">{pass.name}</p><p className={s.state} data-good="">{line}</p></div>
          <CheckIn code={code} />
        </div>
      )}
      <div className={`${ticket.ticket} ${s.pass}`}>
        <div className={ticket.body}>
          <div className={s.face} data-plain={works ? undefined : ""}>
            {works && <Qr code={code} />}
            <div className={s.who}>
              <h2>{pass.name}</h2>
              <p className={s.state} data-good={good ? "" : undefined}>{line}</p>
            </div>
          </div>
        </div>
        <div className={ticket.stub}>
          <dl className={s.facts}>
            <div>
              <dt>When</dt>
              <dd><time dateTime={pass.startsAt}>{pass.precision === "day" || pass.precision === "month" ? formatWhen({ ...pass, precision: pass.precision }) : formatEventDate(pass.startsAt)}</time></dd>
            </div>
            {!pass.precision && <div><dt>Till</dt><dd>{formatDay(pass.startsAt) === formatDay(pass.endsAt) ? formatTime(pass.endsAt) : formatEventDate(pass.endsAt)}</dd></div>}
            <div><dt>Where</dt><dd>{pass.venue ?? "Venue to come"}</dd></div>
          </dl>
        </div>
      </div>
      <div className={s.after}>
        <p className="t-lead">{
          works ? pass.checkedInAt ? "This pass has been used. It won't open the door twice." : "Hold the code up at the door. Whoever has this link has the seat, so don't pass it around."
            : current ? "Seats go to whoever has waited longest. If one frees up for you, the code appears here."
              : pass.over && !pass.calledOff ? "Hope it was a good one." : pass.calledOff ? "You don't have to do anything." : "Want to come after all? RSVP again from the event's page."
        }</p>
        {current && pass.status === "going" && !pass.precision && <a href={`/events/${pass.slug}/event.ics`} download>Add to calendar</a>}
        {pass.over && !pass.calledOff ? <Link href={`/memories/${pass.slug}`}>See its page in our memories</Link> : <Link href={pass.calledOff ? "/events" : `/events/${pass.slug}`}>{pass.calledOff ? "See what else is on" : "About this event"}</Link>}
        {current && !pass.checkedInAt && (mine || runs
          ? <CancelPlace code={code} waiting={pass.status === "waitlist"} />
          : !me && <Link href={`/sign-in?next=${encodeURIComponent(`/pass/${code}`)}`} prefetch={false}>{pass.status === "waitlist" ? "Sign in to leave the waitlist" : "Can't come? Sign in to give up this seat"}</Link>)}
      </div>
    </main>
  );
}
