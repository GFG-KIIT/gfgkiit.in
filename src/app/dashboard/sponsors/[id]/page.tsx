import { notFound } from "next/navigation";
import { ActionForm, ButtonLink, ConfirmButton, DashField, DashSelect, DashText, DataTable, FieldRow, InlineAction, Note, PageHead, Panel, Split, Status, SubmitButton, showDay } from "@/components/dash";
import { keptPrivate, stageOptions, type Stage } from "@/components/dash-sponsors/shared";
import { Due } from "@/components/dash-tasks/Due";
import { eventPicks, owners } from "@/components/dash-tasks/people";
import { isId } from "@/components/dash-tasks/shared";
import bits from "@/components/dash-tasks/bits.module.css";
import { notesSeen } from "@/lib/notes";
import { asMe, requireRoom } from "@/lib/session";
import { addPromise, removePromise, removeSponsor, saveDetails, saveNext, saveNotes, tickPromise } from "../actions";

export const metadata = { title: "Sponsor" };
type Sponsor = { name: string; contact: string | null; email: string | null; stage: Stage; eventId: string | null; ownerId: string | null; paise: string | null; inKind: string | null; next: string | null; day: string | null; days: number | null; notes: string | null };
type Promised = { id: string; what: string; day: string | null; days: number | null; doneAt: Date | null };

export default async function SponsorPage({ params }: PageProps<"/dashboard/sponsors/[id]">) {
  const { id } = await params;
  await requireRoom("sponsors", `/dashboard/sponsors/${id}`);
  if (!isId(id)) notFound();
  const found = await asMe(async (tx) => {
    const [s] = await tx<Sponsor[]>`
      select name, contact_name as contact, contact_email as email, stage, event_id as "eventId", owner_id as "ownerId", amount_paise as paise, in_kind as "inKind",
        next_step as next, next_on::text as day, next_on - (now() at time zone 'Asia/Kolkata')::date as days, notes
      from sponsors where id = ${id}`;
    if (!s) return null;
    return {
      s,
      promises: await tx<Promised[]>`
        select id, what, due_on::text as day, due_on - (now() at time zone 'Asia/Kolkata')::date as days, done_at as "doneAt"
        from sponsor_promises where sponsor_id = ${id} order by done_at is not null, due_on nulls last, id`,
      people: await owners(tx, { first: "sponsorships", keep: s.ownerId }),
      events: await eventPicks(tx, s.eventId),
    };
  });
  if (!found) notFound();
  const { s, promises, people, events } = found;
  const owed = promises.filter((p) => !p.doneAt).length;
  return (
    <>
      <PageHead back={{ href: "/dashboard/sponsors", label: "sponsors" }} title={s.name} line={keptPrivate} actions={s.email && <ButtonLink look="clear" href={`mailto:${encodeURIComponent(s.email).replace("%40", "@")}`}>Email {s.contact || "them"}</ButtonLink>} />
      <Split side={
        <>
          <Panel title="Details">
            <ActionForm action={saveDetails} fields={{ id }} buttons={<SubmitButton look="clear">Save the details</SubmitButton>} defaults={{ name: s.name, contact: s.contact, email: s.email, event: s.eventId, owner: s.ownerId, amount: s.paise && Number(s.paise) / 100, kind: s.inKind }}>
              <DashField label="Sponsor" name="name" maxLength={100} />
              <DashField label="Who we talk to" name="contact" optional maxLength={80} autoComplete="off" />
              <DashField label="Their email" name="email" type="email" optional maxLength={160} autoComplete="off" />
              <DashField label="Money, in rupees" name="amount" optional inputMode="decimal" autoComplete="off" placeholder="25,000" />
              <DashField label="In kind" name="kind" optional maxLength={200} placeholder="Swag, snacks, cloud credits" />
              <DashSelect label="For the event" name="event" optional pick="No event" options={events} />
              <DashSelect label="Who looks after them" name="owner" optional pick="Nobody yet" options={people} hint="Members can't open this page. If you pick one, give them a task too." />
            </ActionForm>
          </Panel>
          <div>
            <ConfirmButton action={removeSponsor} fields={{ id }} small look="quiet" label="Delete this sponsor" title={`Delete ${s.name}?`} what="Their contact, notes and every promise go too, for the whole team. If they said no, change the stage instead, so nobody asks them twice. This can't be undone." confirm="Delete the sponsor" keep="Keep them" />
          </div>
        </>
      }>
        <Panel title="What's next" actions={s.stage !== "done" && s.stage !== "declined" && (s.days ?? 1) <= 0 && <Due days={s.days} day={s.day} />}>
          <ActionForm action={saveNext} fields={{ id }} submit="Save what's next" defaults={{ stage: s.stage, next: s.next, on: s.day }}>
            <DashField label="Next step" name="next" optional maxLength={200} autoComplete="off" placeholder="Send the event deck" />
            <FieldRow>
              <DashField label="By" name="on" type="date" optional />
              <DashSelect label="Where things stand" name="stage" options={stageOptions} />
            </FieldRow>
          </ActionForm>
        </Panel>
        <Panel title="What we promised them" line={promises.length ? (owed ? `${owed} still to deliver.` : "All delivered.") : undefined}>
          {s.stage === "declined" && owed > 0 && <Note>They said no, so these don&apos;t count among the promises we owe.</Note>}
          {!promises.length ? <p className={bits.quiet}>Nothing yet. Logo on the poster, a stall, a post on Instagram: write it down the day you say it.</p> : <DataTable
            caption="Promises"
            rows={promises}
            rowKey={(p) => p.id}
            columns={[
              { head: "Promise", cell: (p) => p.what },
              { head: "Due", cell: (p) => (p.doneAt ? <Status tone="good">Delivered {showDay(p.doneAt)}</Status> : <Due days={p.days} day={p.day} />), phone: "beside" },
            ]}
            actions={(p) => (
              <>
                <InlineAction action={tickPromise} fields={{ id: p.id, done: p.doneAt ? "no" : "yes" }} about={p.what} look={p.doneAt ? "quiet" : "clear"}>{p.doneAt ? "Not delivered after all" : "Delivered"}</InlineAction>
                {!p.doneAt && <ConfirmButton action={removePromise} fields={{ id: p.id }} small look="quiet" about={p.what} label="Remove" title="Remove this promise?" what={`"${p.what}" comes off the list for good. Do this only if we never promised it. If it's done, press Delivered instead.`} confirm="Remove the promise" keep="Keep it" />}
              </>
            )}
            empty={null}
          />}
          <ActionForm action={addPromise} fields={{ id }} buttons={<SubmitButton look="clear" sending="Adding">Add the promise</SubmitButton>} resetOnOk>
            <FieldRow>
              <DashField label="We promised" name="what" maxLength={200} autoComplete="off" />
              <DashField label="By" name="due" type="date" optional />
            </FieldRow>
          </ActionForm>
        </Panel>
        <Panel title="Notes">
          <ActionForm action={saveNotes} fields={{ id }} seen={notesSeen(s.notes)} buttons={<SubmitButton look="clear">Save the notes</SubmitButton>} defaults={{ notes: s.notes }}>
            <DashText label="What they said, and when" name="notes" optional rows={6} maxLength={4000} />
          </ActionForm>
        </Panel>
      </Split>
    </>
  );
}
