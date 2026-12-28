import { ButtonLink, DataTable, Empty, PageHead, Pager, SearchBox, Status, Toolbar, oneParam, pageParam } from "@/components/dash";
import { eventWhen, type RunEvent } from "@/components/dash-certificates/event";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Certificates" };
const PER = 25;
type Row = RunEvent & { came: number; waiting: number; issued: number; total: number };

export default async function CertificatesPage({ searchParams }: PageProps<"/dashboard/certificates">) {
  await requireRoom("certificates");
  const params = await searchParams;
  const q = oneParam(params.q), page = pageParam(params.page);
  const rows = await asMe((tx) => tx<Row[]>`
    select e.id, e.title, e.slug, e.starts_at as "startsAt", e.ends_at as "endsAt", e.precision, true as over,
      (select count(*) from rsvps r where r.event_id = e.id and r.checked_in_at is not null)::int as came,
      (select count(*) from rsvps r where r.event_id = e.id and r.checked_in_at is not null and r.email is not null and not exists (select from certificates c where c.rsvp_id = r.id and c.kind = 'attended'))::int as waiting,
      (select count(*) from certificates c where c.event_id = e.id and c.revoked_at is null)::int as issued,
      count(*) over ()::int as total
    from events e
    where e.state = 'published' and e.ends_at <= now() and app.runs_event(e.id) and position(lower(${q}) in lower(e.title)) > 0
    order by e.ends_at desc, e.id limit ${PER} offset ${(page - 1) * PER}`);
  const total = rows[0]?.total ?? 0;
  return (
    <>
      <PageHead title="Certificates" line="Pick an event that's over. Everyone who was checked in at the door can get one." actions={<ButtonLink look="clear" href="/certificates">Check a code</ButtonLink>} />
      <Toolbar end={total > 0 && `${total} ${total === 1 ? "event" : "events"}`}>
        <SearchBox label="Search events" />
      </Toolbar>
      <DataTable
        caption="Finished events"
        rows={rows}
        rowKey={(e) => e.id}
        href={(e) => `/dashboard/certificates/${e.slug}`}
        columns={[
          { head: "Event", cell: (e) => e.title },
          { head: "When", cell: (e) => eventWhen(e) },
          { head: "Checked in", cell: (e) => e.came || "Nobody", align: "end" },
          { head: "Certificates", cell: (e) => e.issued || "None", align: "end" },
          { head: "Next", cell: (e) => (e.waiting ? <Status tone="waiting">{e.waiting} to issue</Status> : e.issued ? <Status tone="good">All issued</Status> : null), phone: "beside" },
        ]}
        empty={page > 1 ? <PastEnd href="/dashboard/certificates" /> : q
          ? <Empty title="No finished event has that name" action={<ButtonLink look="clear" href="/dashboard/certificates">Show all of them</ButtonLink>}>Try fewer letters.</Empty>
          : <Empty title="None of your events are over yet">An event shows up here once it has ended. Check people in at the door, and this becomes one press.</Empty>}
      />
      <Pager total={total} per={PER} />
    </>
  );
}
