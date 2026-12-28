import { notFound } from "next/navigation";
import { kindWords, type Kind } from "@/components/certificates/words";
import { ButtonLink, ConfirmButton, DashField, DataTable, Empty, Fact, FactRow, InlineAction, LinkTabs, Note, PageHead, Pager, Panel, SearchBox, Status, Toolbar, oneParam, pageParam, showDay } from "@/components/dash";
import { eventWhen, myEvent } from "@/components/dash-certificates/event";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { atLeast } from "@/lib/access";
import { wired } from "@/lib/env";
import { asMe, requireRoom } from "@/lib/session";
import { deleteCertificate, fixWording, issueAll, setRevoked } from "../actions";

export const metadata = { title: "Certificates for an event" };
const PER = 50;
/** Someone with a certificate, or someone who was checked in and is still waiting for theirs. */
type Row = { key: string; id: string | null; code: string | null; name: string; kind: Kind; detail: string | null; issuedAt: Date | null; revoked: boolean };
type Counts = { came: number; cleared: number; waiting: number; issued: number; revoked: number };

export default async function EventCertificatesPage({ params, searchParams }: PageProps<"/dashboard/certificates/[slug]">) {
  const { slug } = await params;
  const me = await requireRoom("certificates", `/dashboard/certificates/${slug}`);
  const event = await myEvent(slug);
  if (!event) notFound();
  const home = `/dashboard/certificates/${event.slug}`;
  const back = { href: "/dashboard/certificates", label: "certificates" };
  if (!event.over) return <PageHead back={back} title={event.title} line={`It isn't over yet. Come back after it ends on ${showDay(event.endsAt)}.`} />;

  const search = await searchParams;
  const q = oneParam(search.q), show = oneParam(search.show), page = pageParam(search.page);
  const { counts, rows } = await asMe(async (tx) => {
    const [counts] = await tx<Counts[]>`
      with came as (select r.email is null as cleared, exists (select from certificates c where c.rsvp_id = r.id and c.kind = 'attended') as has from rsvps r where r.event_id = ${event.id} and r.checked_in_at is not null)
      select (select count(*) from came)::int as came, (select count(*) from came where cleared and not has)::int as cleared, (select count(*) from came where not cleared and not has)::int as waiting,
        (select count(*) from certificates where event_id = ${event.id} and revoked_at is null)::int as issued, (select count(*) from certificates where event_id = ${event.id} and revoked_at is not null)::int as revoked`;
    const rows = await tx<(Row & { total: number })[]>`
      with everyone as (
        select c.id::text as key, c.id, c.code, c.name, c.kind, c.detail, c.issued_at as "issuedAt", c.revoked_at is not null as revoked from certificates c where c.event_id = ${event.id}
        union all
        select r.id::text, null, null, r.name, 'attended', null, null, false from rsvps r
        where r.event_id = ${event.id} and r.checked_in_at is not null and r.email is not null and not exists (select from certificates c where c.rsvp_id = r.id and c.kind = 'attended'))
      select *, count(*) over ()::int as total from everyone
      where position(lower(${q}) in lower(name)) > 0 and case ${show} when 'waiting' then id is null when 'special' then kind <> 'attended' when 'revoked' then revoked else true end
      order by lower(name), key limit ${PER} offset ${(page - 1) * PER}`;
    return { counts, rows };
  });
  const total = rows[0]?.total ?? 0;
  const add = `${home}/new`;

  return (
    <>
      <PageHead back={back} title={event.title} line={eventWhen(event)} actions={<ButtonLink look={counts.waiting ? "clear" : "solid"} href={add}>Add a winner or helper</ButtonLink>} />
      {counts.waiting > 0 && (
        <Panel
          title={`${counts.waiting} ${counts.waiting === 1 ? "person was" : "people were"} checked in and ${counts.waiting === 1 ? "has" : "have"} no certificate yet`}
          line={wired.mailsPeople() ? "One press makes them all and mails each person their link." : "One press makes them all. Then download the links here and send each person theirs."}
          actions={<InlineAction action={issueAll} fields={{ event: event.id }} look="solid" small={false} sending="Making them">{counts.waiting === 1 ? "Issue the certificate" : `Issue all ${counts.waiting}`}</InlineAction>}
        >
          <p>A misspelt name can be fixed afterwards. The link stays the same.</p>
        </Panel>
      )}
      {counts.cleared > 0 && <Note>{counts.cleared} of the people checked in can&apos;t get one any more, because their details have been removed.</Note>}
      <FactRow>
        <Fact value={counts.came}>checked in</Fact>
        <Fact value={counts.issued}>{counts.issued === 1 ? "certificate" : "certificates"} out</Fact>
        {counts.revoked > 0 && <Fact value={counts.revoked}>taken back</Fact>}
      </FactRow>
      <Toolbar end={counts.issued + counts.revoked > 0 && <ButtonLink look="quiet" small prefetch={false} download href={`/dashboard/downloads/certificates.csv?event=${event.slug}`}>Download the links</ButtonLink>}>
        <LinkTabs label="Which people" param="show" items={[{ value: "", label: "Everyone" }, { value: "waiting", label: "No certificate yet" }, { value: "special", label: "Winners and helpers" }, ...(counts.revoked || show === "revoked" ? [{ value: "revoked", label: "Taken back" }] : [])]} />
        <SearchBox label="Search names" />
      </Toolbar>
      <DataTable
        caption={`People and certificates for ${event.title}`}
        rows={rows}
        rowKey={(r) => r.key}
        columns={[
          { head: "Name", cell: (r) => r.name },
          { head: "What for", cell: (r) => [kindWords[r.kind].short, r.detail].filter(Boolean).join(": ") },
          { head: "Issued", cell: (r) => r.issuedAt && showDay(r.issuedAt), width: "17ch", phone: "hide" },
          { head: "State", cell: (r) => (r.revoked ? <Status tone="bad">Taken back</Status> : r.id ? <Status tone="good">Out</Status> : <Status tone="waiting">Not yet</Status>), phone: "beside" },
        ]}
        actions={(r) => r.id && r.code && (
          <>
            <ButtonLink look="clear" small href={`/certificates/${r.code}`} aria-label={`Open the certificate for ${r.name}`}>Open</ButtonLink>
            <ConfirmButton action={fixWording} fields={{ id: r.id }} small bad={false} about={r.name} label="Fix" title="Fix the wording" what="The link and the QR code stay the same. Anyone who saved a copy should save it again." confirm="Save the change" sending="Saving" keep="Cancel">
              <DashField label="Name on the certificate" name="name" defaultValue={r.name} maxLength={80} autoComplete="off" />
              {r.kind !== "attended" && <DashField label={r.kind === "won" ? "What they won" : "Detail"} name="detail" defaultValue={r.detail ?? ""} optional={r.kind !== "won"} maxLength={80} autoComplete="off" />}
            </ConfirmButton>
            {r.revoked
              ? <ConfirmButton action={setRevoked} fields={{ id: r.id, to: "valid" }} small bad={false} about={r.name} label="Give back" title={`Give ${r.name} the certificate back?`} what="Their link shows the certificate again, and it counts as real. They aren't told by mail." confirm="Give it back" />
              : <ConfirmButton action={setRevoked} fields={{ id: r.id, to: "revoked" }} small about={r.name} label="Take back" title={`Take back ${r.name}'s certificate?`} what="Anyone who opens the link or scans the QR code reads that it no longer counts. They aren't told by mail. You can give it back later." confirm="Take it back" keep="Keep it" />}
            {atLeast(me.access, "core") && <ConfirmButton action={deleteCertificate} fields={{ id: r.id }} small look="quiet" about={r.name} label="Delete" title={`Delete ${r.name}'s certificate?`} what={`For someone who wants their name gone. The link and the QR code stop finding anything, and this can't be undone.${r.kind === "attended" ? " If they were checked in, also remove their details on the event, or the next Issue makes them a new one." : ""}`} confirm="Delete the certificate" keep="Keep it" />}
          </>
        )}
        empty={page > 1 ? <PastEnd href={home} /> : q || show
          ? <Empty title="Nobody here matches that" action={<ButtonLink look="clear" href={home}>Show everyone</ButtonLink>}>Try fewer letters, or another tab.</Empty>
          : <Empty title="Nobody was checked in" action={<ButtonLink look="clear" href={add}>Add a winner or helper</ButtonLink>}>Attendance certificates come from scanning passes at the door. You can still add winners, speakers and helpers by hand.</Empty>}
      />
      <Pager total={total} per={PER} />
    </>
  );
}
