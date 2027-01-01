import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ButtonLink, ConfirmButton, DataTable, Empty, Fact, FactRow, InlineAction, LinkTabs, Note, PageHead, Pager, Pairs, Panel, SearchBox, Status, Switch, Toolbar, oneParam, pageParam, showDay, showTime, showWhen } from "@/components/dash";
import styles from "@/components/dash-events/events.module.css";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { UpcomingTicket } from "@/components/events/Ticket";
import { kinds, needsTeam } from "@/components/events/time";
import { atLeast } from "@/lib/access";
import { domainName } from "@/lib/content";
import { wired } from "@/lib/env";
import { asMe, requireRoom } from "@/lib/session";
import { cancelEvent, cancelPlace, checkInByHand, copyToSheet, deleteDraft, publishEvent, undoCheckIn, unpublishEvent, wipePlace } from "../actions";
import { asTicket, like, loadCounts, loadEvent, loadUntold, mayTurn, type Counts, type EventRow } from "../data";

const PER = 50;
type Rsvp = { id: string; name: string; email: string | null; year: string | null; branch: string | null; team: string | null; status: "going" | "waitlist" | "cancelled"; in: Date | null; total: number };
type Params = Awaited<PageProps<"/dashboard/events/[id]">["searchParams"]>;

export const metadata = { title: "An event" };

export default async function EventPage({ params, searchParams }: PageProps<"/dashboard/events/[id]">) {
  const { id } = await params;
  const me = await requireRoom("events", `/dashboard/events/${id}`);
  const event = await loadEvent(id);
  if (!event) notFound();
  const [counts, untold] = await Promise.all([loadCounts(id), loadUntold(event)]);
  const { state, over } = event;
  const draft = state === "draft", live = state === "published" && !over;

  return (
    <>
      <PageHead
        back={{ href: "/dashboard/events", label: "events" }}
        title={event.title}
        line={<Line event={event} />}
        actions={
          <>
            {live && <ButtonLink href={`/dashboard/scan?event=${id}`} look={event.today ? "solid" : "clear"}>Scan passes</ButtonLink>}
            {state !== "cancelled" && !over && <ButtonLink look="clear" href={`/events/${event.slug}/preview`}>Preview its page</ButtonLink>}
            {state !== "cancelled" && <ButtonLink look="clear" href={`/dashboard/events/${id}/edit`}>Edit</ButtonLink>}
            {!draft && !(over && state === "cancelled") && <ButtonLink look="clear" href={over ? `/memories/${event.slug}` : `/events/${event.slug}`}>See it on the site</ButtonLink>}
          </>
        }
      />
      {state !== "cancelled" && (!over || draft) && (
        <Panel title="Live on the site" line={mayTurn(me, event)
          ? draft ? "Hidden. Only the team sees it. Switch it on, and everyone can see it and book." : counts.going + counts.waiting ? "Everyone sees it. People have booked, so it can't be hidden any more." : "Everyone sees it. You can hide it again until somebody books."
          : draft ? "Hidden. The president switches whole-chapter events on." : "Everyone sees it. The president switched it on."}>
          {mayTurn(me, event) ? <Switch on={!draft} action={draft ? publishEvent : unpublishEvent} fields={{ id }} label="Live on the site" words={["Live", "Hidden"]} /> : <Status tone={draft ? undefined : "good"}>{draft ? "Hidden" : "Live"}</Status>}
        </Panel>
      )}
      {state === "cancelled" && (!over || untold.length > 0) && (
        <Note tone="bad">
          Cancelled. {!untold.length ? (wired.mailsPeople() ? "Everyone who had a seat or was waiting gets a mail." : "Nobody had booked, so there's nobody to tell.") : <>
            {untold.length} {untold.length === 1 ? "person" : "people"} who booked {untold.length === 1 ? "hasn't" : "haven't"} been mailed about it. {over ? "The event's time has passed, so they won't be." : wired.mailsPeople() ? "Mail leaves until the day's limit is reached, and the rest waits for tomorrow. If that's too late, write to them yourself." : "The site doesn't mail students, so tell them yourself."}
            <Bcc emails={untold} />
          </>}
        </Note>
      )}
      {draft ? <About event={event} /> : <Rsvps event={event} counts={counts} core={atLeast(me.access, "core")} params={await searchParams} />}
      <Rare event={event} counts={counts} turns={mayTurn(me, event)} />
    </>
  );
}

const Line = ({ event: e }: { event: EventRow }) => (
  <>
    {e.precision === "year" ? showDay(e.startsAt).split(/\s/).at(-1) : e.precision === "month" || e.precision === "day" ? showDay(e.startsAt) : `${showWhen(e.startsAt)} to ${showDay(e.startsAt) === showDay(e.endsAt) ? showTime(e.endsAt) : showWhen(e.endsAt)}`}
    {e.venue && `, ${e.venue}`}
    {/* A draft says it further down, and once it's over or called off nobody asks. */}
    {e.state === "published" && !e.over && (e.closed ? ". RSVPs have closed." : e.rsvpClosesAt && `. RSVPs close ${showWhen(e.rsvpClosesAt)}.`)}{" "}
    {e.state === "draft" ? <Status>Hidden</Status> : e.state === "cancelled" ? <Status tone="bad">Cancelled</Status> : e.over ? <Status>Over</Status> : e.today ? <Status tone="good">Today</Status> : <Status tone="good">Live</Status>}
  </>
);

/** Addresses to write to by hand. One click selects them all. */
const Bcc = ({ emails, open = "Show their addresses" }: { emails: string[]; open?: string }) => (
  <details className={styles.untold}>
    <summary>{open}</summary>
    <p>Click them once to select them all, and paste them in Bcc, so nobody sees the others.</p>
    <p className={styles.address}>{emails.join(", ")}</p>
  </details>
);

async function Rsvps({ event, counts, core, params }: { event: EventRow; counts: Counts; core: boolean; params: Params }) {
  const { id, seats } = event, team = needsTeam(event.kind);
  const q = oneParam(params.q), show = oneParam(params.show), page = pageParam(params.page);
  const [rows, [{ sheet }], emails] = await asMe(async (tx) => {
    const wanted = show === "going" ? tx`status = 'going'` : show === "waiting" ? tx`status = 'waitlist'` : show === "in" ? tx`checked_in_at is not null` : show === "cancelled" ? tx`status = 'cancelled'` : tx`status <> 'cancelled'`;
    return [
      await tx<Rsvp[]>`
        select id, name, email, year, branch, team, status, checked_in_at as "in", count(*) over ()::int as total
        from rsvps where event_id = ${id} and ${wanted} and (name ilike ${like(q)} or email ilike ${like(q)})
        order by ${show === "waiting" ? tx`created_at` : tx`lower(name)`}, id limit ${PER} offset ${(page - 1) * PER}`,
      await tx<{ sheet: string | null }[]>`select app.event_sheet(${id}) as sheet`,
      await tx<{ email: string }[]>`select email from rsvps where event_id = ${id} and ${wanted} and email is not null and (name ilike ${like(q)} or email ilike ${like(q)}) order by lower(email)`,
    ] as const;
  });
  const booked = counts.going + counts.waiting, open = event.state === "published" && !event.over;
  const none = booked + counts.cancelled === 0;
  // Rare or hard to undo, so they wait under "More" and Check in stands alone at the door.
  const cancels = (r: Rsvp) => open && r.status !== "cancelled" && !r.in, wipes = (r: Rsvp) => core && r.email;
  return (
    <>
      <FactRow>
        <Fact value={counts.going}>going</Fact>
        <Fact value={counts.waiting}>waiting</Fact>
        <Fact value={counts.inside}>checked in</Fact>
        {!seats ? <Fact value="No limit">on seats</Fact> : counts.going > seats ? <Fact value={counts.going - seats}>over the {seats} seats</Fact> : <Fact value={seats - counts.going}>of {seats} seats left</Fact>}
      </FactRow>
      {!none && (
        <Toolbar end={
          <>
            {wired.sheets() && sheet && <InlineAction action={copyToSheet} fields={{ id }} sending="Copying">Copy to Sheet now</InlineAction>}
            {/* A plain link: this is a file, not a page to move to. */}
            <a className={styles.download} href={`/dashboard/events/${id}/rsvps.csv`} download>Download the list</a>
          </>
        }>
          <LinkTabs label="Which RSVPs" param="show" items={[
            { value: "", label: "Everyone" }, { value: "going", label: "Going" }, { value: "waiting", label: "Waiting" }, { value: "in", label: "Checked in" }, { value: "cancelled", label: "Cancelled" },
          ]} />
          <SearchBox label="Search by name or email" />
        </Toolbar>
      )}
      {emails.length > 0 && <Bcc emails={emails.map((e) => e.email)} open={`Addresses of ${emails.length === 1 ? "this person" : `these ${emails.length} people`}, for a mail`} />}
      <DataTable
        caption={`RSVPs for ${event.title}`}
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { head: "Name", cell: (r) => r.name },
          { head: "Email", cell: (r) => r.email, loose: true },
          { head: "Year", cell: (r) => [r.year, r.branch].filter(Boolean).join(", "), loose: true },
          ...(team ? [{ head: "Team", cell: (r: Rsvp) => r.team }] : []),
          { head: "State", cell: (r) => <Place rsvp={r} />, phone: "beside" as const },
        ]}
        actions={(r) => (
          <>
            {event.state === "published" && r.status === "going" && !r.in && <InlineAction action={checkInByHand} fields={{ id: r.id }} about={r.name} sending="Checking in">Check in</InlineAction>}
            {r.in && <InlineAction action={undoCheckIn} fields={{ id: r.id }} about={r.name} sending="Undoing">Undo check-in</InlineAction>}
            {(cancels(r) || wipes(r)) && (
              <details name="rsvp" className={styles.more}>
                <summary>More<span className="sr-only">: {r.name}</span></summary>
                {cancels(r) && (
                  <ConfirmButton
                    action={cancelPlace}
                    fields={{ id: r.id }}
                    small
                    look="quiet"
                    about={r.name}
                    label="Cancel RSVP"
                    title={`Cancel ${r.name}'s RSVP?`}
                    what={`${r.status === "going" && counts.waiting ? "Their seat goes to the first person on the waitlist. " : ""}They aren't mailed about it, so tell them yourself. They can book again while RSVPs are open.`}
                    confirm="Cancel their RSVP"
                    keep="Keep it"
                  />
                )}
                {wipes(r) && (
                  <ConfirmButton
                    action={wipePlace}
                    fields={{ id: r.id }}
                    small
                    look="quiet"
                    about={r.name}
                    label="Remove details"
                    title={`Remove ${r.name}'s details?`}
                    what={`For someone who asks us to forget them. Their name, email and the rest leave this list${sheet ? " and the Sheet" : ""} for good, and only the count stays.${open && r.status !== "cancelled" ? " They lose their place too." : ""} A certificate is separate: delete that under Certificates.`}
                    confirm="Remove their details"
                    keep="Keep them"
                  />
                )}
              </details>
            )}
          </>
        )}
        empty={page > 1 ? <PastEnd href={`/dashboard/events/${id}${show ? `?show=${encodeURIComponent(show)}` : ""}`} /> : none
          ? <Empty title="No RSVPs yet">{!open ? "Nobody booked a seat through the site." : event.closed ? "RSVPs have closed and nobody booked. To open them again, change the closing time under Edit." : "They show up here as people book. Share the event's page to get it going."}</Empty>
          : <Empty title={q ? "Nobody like that here" : "Nobody here"} action={(q || show) && <ButtonLink look="clear" href={`/dashboard/events/${id}`}>Show everyone</ButtonLink>}>{q ? "Try fewer letters, or look under Cancelled." : "Try another tab."}</Empty>}
      />
      <Pager total={rows[0]?.total ?? 0} per={PER} />
    </>
  );
}
function Place({ rsvp: r }: { rsvp: Rsvp }) {
  if (r.in) return <Status tone="good">In at {showTime(r.in)}</Status>;
  return r.status === "going" ? <Status>Going</Status> : r.status === "waitlist" ? <Status tone="waiting">Waiting</Status> : <Status tone="bad">Cancelled</Status>;
}

/** The ticket as people will see it, and everything that isn't on it. */
const About = ({ event: e }: { event: EventRow }) => (
  <>
    {!e.over && (
      <Panel title={e.state === "draft" ? "How the ticket will look" : "The ticket"}>
        {/* The real public ticket. Its links would lead to a page that isn't there yet, so nothing in it can be pressed. */}
        <div className={styles.ticket} inert><UpcomingTicket event={asTicket(e)} /></div>
      </Panel>
    )}
    <Panel title="Everything else">
      <Pairs items={[
        { label: "Kind", value: kinds[e.kind][0] },
        { label: "Domain", value: domainName(e.domain ?? undefined) ?? "The whole chapter" },
        { label: "Venue", value: e.venue ?? "Not set. The page says it's still to come." },
        { label: "Seats", value: e.seats ?? "No limit" },
        { label: "RSVPs close", value: e.rsvpClosesAt ? showWhen(e.rsvpClosesAt) : "When the event ends" },
        { label: "Who can come", value: "KIIT students, signed in with their KIIT mail" },
        { label: "Details", value: e.details.length > 0 && paragraphs(e.details) },
        { label: "Bring", value: e.bring.join(", ") },
        { label: "Running order", value: e.schedule.length > 0 && paragraphs(e.schedule.map((s) => `${showDay(e.startsAt) === showDay(e.endsAt) ? showTime(s.at) : showWhen(s.at)}: ${s.title}. ${s.note}`)) },
        { label: "Link", value: e.linkHref && <a href={e.linkHref} target="_blank" rel="noreferrer">{e.linkLabel}</a> },
        { label: "Address", value: `/events/${e.slug}` },
      ]} />
    </Panel>
  </>
);
const paragraphs = (lines: string[]) => <div className={styles.paragraphs}>{lines.map((line, i) => <p key={i}>{line}</p>)}</div>;

/** What happens once in a while, away from the buttons people press all evening. */
function Rare({ event: e, counts, turns }: { event: EventRow; counts: Counts; /** May they hide it? */ turns: boolean }) {
  const fields = { id: e.id }, booked = counts.going + counts.waiting;
  const items: { title: string; line: string; button: ReactNode }[] = [
    { title: "Run it again", line: "A new draft with the same words, seats and running order.", button: <ButtonLink look="clear" small href={`/dashboard/events/${e.id}/copy`}>Copy this event</ButtonLink> },
  ];
  if (e.state === "published" && e.over && !booked && turns) items.push({
    title: "Take it off the site", line: "It becomes a draft again. Possible only while nobody has booked.",
    button: <ConfirmButton action={unpublishEvent} fields={fields} small bad={false} label="Hide it" title={`Hide ${e.title}?`} what="It disappears from the site, and only the team sees it. Links people already shared stop working until it's live again." confirm="Hide it" keep="Leave it up" />,
  });
  if (e.state === "published" && !e.over) items.push({
    title: "Call it off", line: "It stays on the site, marked as cancelled, so nobody turns up to an empty hall.",
    button: (
      <ConfirmButton
        action={cancelEvent}
        fields={fields}
        small
        label="Cancel the event"
        title={`Cancel ${e.title}?`}
        what={`${!booked ? "Nobody has booked, so nobody needs to be told." : wired.mailsPeople() ? `${booked} ${booked === 1 ? "person who is going or waiting gets a mail" : "people who are going or waiting get a mail"}.` : `${booked} ${booked === 1 ? "person has" : "people have"} booked, and the site doesn't mail them, so you have to. Their addresses stay on this page.`} This can't be undone.`}
        confirm="Cancel the event"
        keep="Keep it on"
        sending="Cancelling"
      />
    ),
  });
  if (e.state === "draft") items.push({
    title: "Throw it away", line: "For drafts that won't happen.",
    button: <ConfirmButton action={deleteDraft} fields={fields} small label="Delete the draft" title={`Delete ${e.title}?`} what="The draft is gone for everyone. This can't be undone." confirm="Delete the draft" keep="Keep it" sending="Deleting" />,
  });
  return (
    <Panel title="Now and then">
      <div className={styles.rare}>{items.map((i) => <div key={i.title}><p>{i.title}<span>{i.line}</span></p>{i.button}</div>)}</div>
    </Panel>
  );
}
