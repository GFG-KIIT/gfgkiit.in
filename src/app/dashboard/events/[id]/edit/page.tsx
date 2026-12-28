import { notFound } from "next/navigation";
import { ButtonLink, Empty, Note, PageHead, Panel } from "@/components/dash";
import { EventForm } from "@/components/dash-events/EventForm";
import { wired } from "@/lib/env";
import { asMe, requireRoom } from "@/lib/session";
import { updateEvent } from "../../actions";
import { loadCounts, loadEvent } from "../../data";
import { formFor, formValues } from "../../form";

export const metadata = { title: "Edit an event" };

export default async function EditEventPage({ params }: PageProps<"/dashboard/events/[id]/edit">) {
  const { id } = await params;
  const me = await requireRoom("events", `/dashboard/events/${id}/edit`);
  const event = await loadEvent(id);
  if (!event) notFound();
  const home = `/dashboard/events/${id}`;
  if (event.state === "cancelled") {
    return (
      <Empty whole title="This event is cancelled" action={<ButtonLink look="clear" href={home}>Go to the event</ButtonLink>}>
        It stays as it was. Copy it to run it again.
      </Empty>
    );
  }
  const [counts, [{ sheet }]] = await Promise.all([loadCounts(id), asMe((tx) => tx<{ sheet: string | null }[]>`select app.event_sheet(${id}) as sheet`)]);
  const holding = counts.going + counts.waiting;
  return (
    <>
      <PageHead back={{ href: home, label: "the event" }} title={`Edit ${event.title}`} line={event.state === "draft" ? "Still a draft, so only the team sees it." : "It's published, so changes show on the site as soon as you save."} />
      {holding > 0 && !event.over && <Note>{holding} {holding === 1 ? "person has" : "people have"} booked. {wired.mailsPeople() ? "If you change when it starts or where it is, they get a mail about it. Other changes aren't mailed." : "The site doesn't mail students, so tell them yourself if the time or place moves. Their addresses are on the event's page."}</Note>}
      <Panel>
        <EventForm action={updateEvent} id={id} seen={event.seen} state={event.state} going={counts.going} back={home} {...formValues(event, sheet)} {...formFor(me)} />
      </Panel>
    </>
  );
}
