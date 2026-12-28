import { notFound } from "next/navigation";
import { DataTable, Empty, PageHead, showDay } from "@/components/dash";
import { domainLabel, isId } from "@/components/dash-people/words";
import { accessName, type Access } from "@/lib/access";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Past team" };
type Row = { id: string; name: string; title: string; domain: string | null; access: Access };

export default async function PastTeamPage({ params }: PageProps<"/dashboard/handover/[id]">) {
  const { id } = await params;
  await requireRoom("handover", `/dashboard/handover/${isId(id) ? id : ""}`);
  if (!isId(id)) notFound();
  const { term, people } = await asMe(async (tx) => {
    const [term] = await tx<{ name: string; endedAt: Date }[]>`select name, ended_at as "endedAt" from terms where id = ${id} and ended_at is not null`;
    return { term, people: await tx<Row[]>`select person_id as id, name, role_title as title, domain, access from term_people where term_id = ${id} order by access desc, domain nulls first, name` };
  });
  if (!term) notFound();
  return (
    <>
      <PageHead back={{ href: "/dashboard/handover", label: "handover" }} title={`The ${term.name} team`} line={`${people.length} ${people.length === 1 ? "person" : "people"}, as they were on ${showDay(term.endedAt)}. Anyone who has deleted their account since isn't here.`} />
      <DataTable
        caption={`The ${term.name} team`}
        rows={people}
        rowKey={(p) => p.id}
        href={(p) => `/dashboard/people/${p.id}`}
        columns={[{ head: "Name", cell: (p) => p.name }, { head: "Title", cell: (p) => p.title }, { head: "Domain", cell: (p) => domainLabel(p.domain) }, { head: "Access", cell: (p) => accessName[p.access] }]}
        empty={<Empty title="Nobody is saved for this year">The team was empty when it closed.</Empty>}
      />
    </>
  );
}
