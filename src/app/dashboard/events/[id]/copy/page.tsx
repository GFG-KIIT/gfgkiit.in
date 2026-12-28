import { notFound } from "next/navigation";
import { ActionForm, ButtonLink, DashField, PageHead, Panel, showDay } from "@/components/dash";
import { requireRoom } from "@/lib/session";
import { copyEvent } from "../../actions";
import { loadEvent } from "../../data";

export const metadata = { title: "Copy an event" };

export default async function CopyEventPage({ params }: PageProps<"/dashboard/events/[id]/copy">) {
  const { id } = await params;
  await requireRoom("events", `/dashboard/events/${id}/copy`);
  const event = await loadEvent(id);
  if (!event) notFound();
  return (
    <>
      <PageHead back={{ href: `/dashboard/events/${id}`, label: "the event" }} title={`Copy ${event.title}`} line="You get a draft with the same words, seats and running order. RSVPs, photos and the Google Sheet stay with the old one." />
      <Panel>
        <ActionForm action={copyEvent} fields={{ id }} submit="Make the draft" sending="Copying" defaults={{ title: event.title }} also={<ButtonLink look="quiet" href={`/dashboard/events/new?from=${id}`}>I don&apos;t know the date yet</ButtonLink>}>
          <DashField label="Title" name="title" maxLength={100} />
          <DashField label="New first day" name="day" type="date" hint={`The old one started on ${showDay(event.startsAt)}. The end, the RSVP closing time and every stop move by the same number of days.`} />
        </ActionForm>
      </Panel>
    </>
  );
}
