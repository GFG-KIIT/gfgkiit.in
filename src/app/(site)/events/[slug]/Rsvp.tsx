import { redirect } from "next/navigation";
import { cache, type ReactNode } from "react";
import { knownYear, years } from "@/components/events/options";
import { type Printed, RsvpTicket, SeatsLeft, Stub, type Who } from "@/components/events/RsvpTicket";
import s from "@/components/events/rsvp.module.css";
import ticket from "@/components/events/ticket.module.css";
import { needsTeam } from "@/components/events/time";
import { getLiveEvent, getMyPlace } from "@/components/pass/live";
import { Qr } from "@/components/pass/Qr";
import { ButtonLink } from "@/components/site/ui";
import ui from "@/components/site/ui.module.css";
import { type ChapterEvent, formatDay, formatEventDate, formatNext, formatTime, site } from "@/lib/content";
import { wired } from "@/lib/env";
import { getMe } from "@/lib/session";

/** Prints no time nobody gave us. */
export const printed = (e: ChapterEvent): Printed => ({
  slug: e.slug, title: e.title, when: formatNext(e), venue: e.venue ?? "Venue to come",
  until: e.precision ? undefined : formatDay(e.startsAt) === formatDay(e.endsAt) ? formatTime(e.endsAt) : formatEventDate(e.endsAt),
});

/** The same ticket with something other than a form on it. */
export function Plain({ event, title, children }: { event: ChapterEvent; title: string; children: ReactNode }) {
  return (
    <div className={`${ticket.ticket} ${s.ticket}`}>
      <div className={`${ticket.body} ${s.body}`}>
        <div className={s.result}>
          <h3 className="t-title">{title}</h3>
          {children}
        </div>
      </div>
      <Stub {...printed(event)} top="Admit one" blank={event.cancelled ? "nobody this time" : "your name here"} />
    </div>
  );
}

const Mail = ({ subject }: { subject: string }) => <a className={s.mail} href={`mailto:${site.email}?subject=${encodeURIComponent(subject)}`}>{site.email}</a>;

/** One read per visit, however many parts of the page ask. */
const visit = cache(async (slug: string) => {
  const [live, me] = await Promise.all([getLiveEvent(slug), getMe()]);
  return { live, me, mine: live && me ? await getMyPlace(live.id) : null };
});

/** The first screen's one solid button. Someone with a place goes to it, everyone else to the ticket below. */
export async function MainButton({ slug }: { slug: string }) {
  if (!wired.database()) return <RsvpLink />;
  const { live, mine } = await visit(slug);
  if (!live || live.state === "cancelled" || live.over) return null;
  if (mine?.place?.status === "going") return <ButtonLink href={`/pass/${mine.place.code}`} prefetch={false}>Open your pass</ButtonLink>;
  if (mine?.place?.status === "waitlist") return <RsvpLink>See your place in line</RsvpLink>;
  return live.closed ? null : <RsvpLink>{live.left === 0 ? "Join the waitlist" : "RSVP"}</RsvpLink>;
}
export const RsvpLink = ({ children = "RSVP" }: { children?: string }) => <a className={`${ui.button} ${ui.solid}`} href="#rsvp">{children}</a>;

/** The title over the ticket, once we know who is looking. */
export async function RsvpTitle({ slug }: { slug: string }) {
  if (!wired.database()) return openTitle;
  const { live, mine } = await visit(slug);
  if (!live || live.state === "cancelled") return "Not this time";
  if (mine?.place?.status === "going") return "Your seat";
  if (mine?.place?.status === "waitlist") return "You're waiting";
  return live.closed ? closedTitle : openTitle;
}
export const openTitle = "Get your name on it", closedTitle = "RSVPs are closed";

/** Everything here is read live, for this visitor: who they are, whether they have a place, and how many seats are left. */
export async function Rsvp({ event }: { event: ChapterEvent }) {
  const common = { printed: printed(event), team: needsTeam(event.kind), email: site.email };
  if (!wired.database()) return <RsvpTicket {...common} who={{ kind: "demo" }} />;

  const { live, me, mine } = await visit(event.slug);
  if (live?.over) redirect(`/memories/${event.slug}`);
  if (!live || live.state === "cancelled") return (
    <Plain event={event} title="This one is called off">
      <p className="t-lead">There&apos;s nothing to RSVP to any more. If you had a seat, you don&apos;t have to do anything.</p>
      <ButtonLink href="/events">See what else is on</ButtonLink>
    </Plain>
  );

  const { place, year, lastYear, branch } = mine ?? { place: null };
  const mailOn = wired.mailsPeople();
  if (me && place && place.status !== "cancelled") return (
    <RsvpTicket {...common} who={{ kind: "person", me: me.personId, name: place.name, askYear: false, cancelled: false }} place={{ ...place, status: place.status, mailOn, calendar: !event.precision, qr: <Qr code={place.code} /> }} />
  );
  if (live.closed) return (
    <Plain event={event} title="Too late to book">
      <p className="t-lead">The list is with the team now. If you still want to come, ask them. They&apos;ll know if there&apos;s room.</p>
      <Mail subject={`Room for one more? ${event.title}`} />
    </Plain>
  );

  const canSignIn = wired.google() || wired.local();
  const signIn = `/sign-in?next=${encodeURIComponent(`/events/${event.slug}#rsvp`)}`;
  if (!me) return (
    <Plain event={event} title={live.left === 0 ? "Sign in to join the waitlist" : "Sign in to take a seat"}>
      {canSignIn ? (
        <>
          <p className="t-lead">Our events are for KIIT students. Sign in with your KIIT mail, and your name comes from your KIIT Google account, so there&apos;s barely anything to type.</p>
          <div className={s.send}>
            <ButtonLink href={signIn}>Sign in to RSVP</ButtonLink>
            {live.left !== null && <SeatsLeft left={live.left} seats={live.seats} />}
          </div>
        </>
      ) : (
        <>
          <p className="t-lead">This one needs a KIIT sign-in, and ours isn&apos;t switched on yet. Until it is, write to us for a seat.</p>
          <Mail subject={`RSVP: ${event.title}`} />
        </>
      )}
    </Plain>
  );
  const who: Who = { kind: "person", me: me.personId, name: me.name, askYear: !knownYear(me.status, year, lastYear), year: years.find((y) => y === lastYear), branch: branch ?? undefined, cancelled: Boolean(place) };
  return <RsvpTicket {...common} who={who} left={live.left} seats={live.seats} />;
}
