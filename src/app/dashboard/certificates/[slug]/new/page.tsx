import { notFound } from "next/navigation";
import { kinds, kindWords } from "@/components/certificates/words";
import { ActionForm, ButtonLink, DashField, DashSelect, PageHead, Panel, showDay } from "@/components/dash";
import { myEvent } from "@/components/dash-certificates/event";
import { wired } from "@/lib/env";
import { asMe, requireRoom } from "@/lib/session";
import { addCertificate } from "../../actions";

export const metadata = { title: "Add a certificate" };

export default async function NewCertificatePage({ params }: PageProps<"/dashboard/certificates/[slug]/new">) {
  const { slug } = await params;
  await requireRoom("certificates", `/dashboard/certificates/${slug}/new`);
  const event = await myEvent(slug);
  if (!event) notFound();
  const home = `/dashboard/certificates/${event.slug}`;
  const back = { href: home, label: event.title };
  if (!event.over) return <PageHead back={back} title="Add a certificate" line={`${event.title} isn't over yet. Come back after it ends on ${showDay(event.endsAt)}.`} />;
  const people = await asMe((tx) => tx<{ value: string; label: string }[]>`
    select id as value, concat_ws(', ', name, nullif(year, ''), nullif(branch, '')) as label from rsvps
    where event_id = ${event.id} and status = 'going' and email is not null order by lower(name), id`);
  return (
    <>
      <PageHead back={back} title="Add a certificate" line="For winners, speakers and the people who made it happen. Everyone checked in gets theirs from the list." />
      <Panel>
        <ActionForm action={addCertificate} fields={{ event: event.id }} submit="Make the certificate" sending="Making it" resetOnOk also={<ButtonLink look="quiet" href={home}>Back to the list</ButtonLink>}>
          <DashSelect label="What did they do?" name="kind" options={kinds.filter((k) => k !== "attended").map((k) => ({ value: k, label: kindWords[k].pick }))} />
          {people.length > 0 && <DashSelect label="Their RSVP" name="rsvp" optional pick="They didn't RSVP" options={people} hint={wired.mailsPeople() ? "Pick it and the link goes to them by mail. It also shows on their account." : "Pick it and the certificate shows on their account."} />}
          <DashField label="Name on the certificate" name="name" optional={people.length > 0} maxLength={80} autoComplete="off" hint={people.length > 0 ? "Leave it empty to use the name on the RSVP." : "Nobody RSVPed with an address we still have, so you'll have to send the link yourself."} />
          <DashField label="What they won, or their topic" name="detail" optional maxLength={80} autoComplete="off" hint="Winners need one, such as First place. For speakers, the topic. Everyone else can skip it." />
        </ActionForm>
      </Panel>
    </>
  );
}
