import { Note, PageHead, Panel, oneParam } from "@/components/dash";
import { EventForm } from "@/components/dash-events/EventForm";
import { requireRoom } from "@/lib/session";
import { createEvent } from "../actions";
import { loadEvent } from "../data";
import { formFor, formValues } from "../form";

export const metadata = { title: "Add an event" };

export default async function NewEventPage({ searchParams }: PageProps<"/dashboard/events/new">) {
  const me = await requireRoom("events", "/dashboard/events/new");
  // Starting from an old event without its dates. Nothing is saved until the form is.
  const from = await loadEvent(oneParam((await searchParams).from));
  const start = from && formValues(from, null);
  const empty = { slug: "", starts: "", ends: "", closes: "" };
  return (
    <>
      <PageHead back={from ? { href: `/dashboard/events/${from.id}`, label: "the event" } : { href: "/dashboard/events", label: "events" }} title={from ? "Copy without dates" : "Add an event"} />
      {from && <Note>Filled in from {from.title}. Its dates are cleared, so set new ones. Nothing is saved yet.</Note>}
      <Panel>
        <EventForm action={createEvent} state="new" defaults={start ? { ...start.defaults, ...empty, domain: me.domain } : { domain: me.domain }} stops={start?.stops ?? []} back={from ? `/dashboard/events/${from.id}` : "/dashboard/events"} {...formFor(me)} />
      </Panel>
    </>
  );
}
