import { ButtonLink, DataTable, Empty, LinkTabs, PageHead, Pager, SearchBox, Status, Switch, Toolbar, oneParam, pageParam, showDay, showTime } from "@/components/dash";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { domainName } from "@/lib/content";
import { atLeast } from "@/lib/access";
import { asMe, requireRoom, type Me } from "@/lib/session";
import { publishEvent, unpublishEvent } from "./actions";
import { like, mayTurn, type EventRow } from "./data";

export const metadata = { title: "Events" };
const PER = 25;
type Row = Pick<EventRow, "id" | "title" | "domain" | "startsAt" | "precision" | "venue" | "state" | "seats" | "today" | "over"> & { live: boolean; going: number; waiting: number; total: number };
type Tabs = { upcoming: number; drafts: number; past: number };

export default async function EventsPage({ searchParams }: PageProps<"/dashboard/events">) {
  const me = await requireRoom("events");
  const params = await searchParams;
  const q = oneParam(params.q), page = pageParam(params.page), asked = oneParam(params.show);
  const show = asked === "drafts" || asked === "past" ? asked : "upcoming";
  const [rows, [counts]] = await asMe(async (tx) => {
    const inTab = show === "drafts" ? tx`e.state = 'draft'` : show === "past" ? tx`e.state <> 'draft' and e.ends_at <= now()` : tx`e.ends_at > now()`;
    return [
      await tx<Row[]>`
        select e.*, n.going, n.waiting from (
          select e.id, e.title, e.domain, e.starts_at as "startsAt", e.precision, e.venue, e.state, e.seats,
            now() between e.starts_at and e.ends_at as live, e.ends_at <= now() as over,
            e.ends_at > now() and (e.starts_at at time zone 'Asia/Kolkata')::date <= (now() at time zone 'Asia/Kolkata')::date as today,
            count(*) over ()::int as total
          from events e where ${inTab} and app.runs_event(e.id) and (e.title ilike ${like(q)} or e.venue ilike ${like(q)})
          order by ${show === "past" ? tx`e.starts_at desc` : tx`e.starts_at`}, e.id limit ${PER} offset ${(page - 1) * PER}
        ) e cross join lateral (
          select count(*) filter (where status = 'going')::int as going, count(*) filter (where status = 'waitlist')::int as waiting from rsvps r where r.event_id = e.id
        ) n
        order by ${show === "past" ? tx`e."startsAt" desc` : tx`e."startsAt"`}, e.id`,
      await tx<Tabs[]>`
        select count(*) filter (where ends_at > now())::int as upcoming, count(*) filter (where state = 'draft')::int as drafts,
          count(*) filter (where state <> 'draft' and ends_at <= now())::int as past from events where app.runs_event(id)`,
    ] as const;
  });
  const total = rows[0]?.total ?? 0;

  return (
    <>
      <PageHead title="Events" line={atLeast(me.access, "core") ? "Every event, and who's coming." : `${domainName(me.domain ?? undefined) ?? "Your domain"}'s events, and who's coming.`} actions={<ButtonLink href="/dashboard/events/new">Add an event</ButtonLink>} />
      <Toolbar>
        <LinkTabs label="Which events" param="show" items={[{ value: "", label: "Upcoming", count: counts.upcoming }, { value: "drafts", label: "Hidden", count: counts.drafts }, { value: "past", label: "Past", count: counts.past }]} />
        <SearchBox label="Search events" />
      </Toolbar>
      <DataTable
        caption="Events"
        rows={rows}
        rowKey={(e) => e.id}
        href={(e) => `/dashboard/events/${e.id}`}
        columns={[
          { head: "Event", cell: (e) => e.title, width: "32%" },
          { head: "When", cell: (e) => when(e) },
          { head: "Where", cell: (e) => e.venue, phone: "hide" },
          { head: "Domain", cell: (e) => domainName(e.domain ?? undefined) ?? "Whole chapter" },
          { head: "Coming", cell: (e) => (e.state === "published" ? `${e.going}${e.seats ? ` of ${e.seats}` : ""}${e.waiting ? `, ${e.waiting} waiting` : ""}` : null) },
          { head: "State", cell: (e) => <State event={e} me={me} />, phone: "beside" },
        ]}
        empty={page > 1 ? <PastEnd href={`/dashboard/events${show === "upcoming" ? "" : `?show=${show}`}`} /> : q
          ? <Empty title="No events match that" action={<ButtonLink look="clear" href={`/dashboard/events${show === "upcoming" ? "" : `?show=${show}`}`}>Clear the search</ButtonLink>}>Try fewer letters, or look under another tab.</Empty>
          : show === "drafts" ? <Empty title="Nothing is hidden">An event that isn&apos;t live yet waits here.</Empty>
            : show === "past" ? <Empty title="Nothing has happened yet">Events move here once they end.</Empty>
              : <Empty title="Nothing coming up">Add an event, or open a past one and copy it.</Empty>}
      />
      <Pager total={total} per={PER} />
    </>
  );
}

function when(e: Row) {
  if (e.precision === "year") return showDay(e.startsAt).split(/\s/).at(-1);
  if (e.precision === "month") return showDay(e.startsAt).split(/\s/).slice(2).join(" ");
  return e.precision === "day" ? showDay(e.startsAt) : `${showDay(e.startsAt)}, ${showTime(e.startsAt)}`;
}
function State({ event: e, me }: { event: Row; me: Me }) {
  if (e.state === "cancelled") return <Status tone="bad">Cancelled</Status>;
  if (!e.live && !e.over && mayTurn(me, e)) return <Switch on={e.state === "published"} action={e.state === "published" ? unpublishEvent : publishEvent} fields={{ id: e.id }} about={e.title} label="Live on the site" words={["Live", "Hidden"]} />;
  if (e.state === "draft") return <Status>Hidden</Status>;
  if (e.live) return <Status tone="good">On now</Status>;
  if (e.today) return <Status tone="good">Today</Status>;
  return <Status tone="good">Live</Status>;
}
