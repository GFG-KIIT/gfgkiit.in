import { ButtonLink, DataTable, Empty, Note, PageHead, Status, oneParam, showDay, showTime } from "@/components/dash";
import { Scanner } from "@/components/dash-events/Scanner";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Scan passes" };
type Door = { id: string; title: string; venue: string | null; startsAt: Date; today: boolean; soon: boolean; going: number; inside: number };

export default async function ScanPage({ searchParams }: PageProps<"/dashboard/scan">) {
  await requireRoom("scan");
  const asked = oneParam((await searchParams).event);
  // Until twelve hours after the end, for whoever forgot to scan a few. "Soon" is when a check-in stops looking like a mistake.
  const doors = await asMe((tx) => tx<Door[]>`
    select e.id, e.title, e.venue, e.starts_at as "startsAt", n.going, n.inside,
      (e.starts_at at time zone 'Asia/Kolkata')::date <= (now() at time zone 'Asia/Kolkata')::date as today, e.starts_at < now() + interval '6 hours' as soon
    from events e cross join lateral (
      select count(*) filter (where status = 'going')::int as going, count(checked_in_at)::int as inside from rsvps r where r.event_id = e.id
    ) n
    where e.state = 'published' and e.ends_at > now() - interval '12 hours' and app.runs_event(e.id)
    order by today desc, e.ends_at < now(), e.starts_at limit 30`);
  const today = doors.filter((d) => d.today);
  // One event today is the usual evening, so nobody has to pick it.
  const door = doors.find((d) => d.id === asked) ?? (!asked && today.length === 1 ? today[0] : undefined);

  if (door) {
    return (
      <>
        <PageHead title={door.title} line={`${showDay(door.startsAt)}, ${showTime(door.startsAt)}${door.venue ? `, ${door.venue}` : ""}`} />
        {!door.soon && <Note tone="bad">This one starts on {showDay(door.startsAt)}. Scanning a pass now really checks that person in.</Note>}
        <Scanner key={door.id} event={door.id} inside={door.inside} going={door.going} />
        {doors.length > 1 && <div><ButtonLink look="quiet" href="/dashboard/scan?event=pick">Scan for another event</ButtonLink></div>}
      </>
    );
  }
  return (
    <>
      <PageHead title="Scan passes" line="Pick the event whose door you're at." />
      {asked && asked !== "pick" && <Note>That event isn&apos;t open for scanning. It may be over, cancelled, or run by another domain.</Note>}
      <DataTable
        caption="Events you can check people in to"
        rows={doors}
        rowKey={(d) => d.id}
        href={(d) => `/dashboard/scan?event=${d.id}`}
        columns={[
          { head: "Event", cell: (d) => d.title },
          { head: "When", cell: (d) => `${showDay(d.startsAt)}, ${showTime(d.startsAt)}` },
          { head: "Where", cell: (d) => d.venue },
          { head: "Checked in", cell: (d) => `${d.inside} of ${d.going}` },
          { head: "Day", cell: (d) => d.today && <Status tone="good">Today</Status>, phone: "beside" },
        ]}
        empty={<Empty title="No doors to work right now" action={<ButtonLink look="clear" href="/dashboard/events">Go to events</ButtonLink>}>Published events you run show up here until twelve hours after they end.</Empty>}
      />
    </>
  );
}
