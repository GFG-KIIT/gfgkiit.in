import { DataTable, Empty, PageHead, Panel, Split, showDay } from "@/components/dash";
import { HandoverForm, type HandoverPerson } from "@/components/dash-people/HandoverForm";
import styles from "@/components/dash-people/handover.module.css";
import { NextSteps } from "@/components/dash-people/NextSteps";
import { domainLabel, yearLabel } from "@/components/dash-people/words";
import { atLeast, type Access } from "@/lib/access";
import { site } from "@/lib/content";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Handover" };
type Row = { id: string; name: string; domain: string | null; year: number | null; title: string; access: Access; approved: boolean; signedIn: boolean };
type Term = { id: string; name: string; startedAt: Date; endedAt: Date | null; people: number; fresh: boolean };

export default async function HandoverPage() {
  const me = await requireRoom("handover");
  const { people, terms } = await asMe(async (tx) => ({
    people: await tx<Row[]>`
      select p.id, p.name, p.domain, p.year, p.role_title as title, p.access, p.status = 'approved' as approved, coalesce(v.user_id is not null, false) as "signedIn"
      from people p left join people_private v on v.person_id = p.id where p.status in ('approved', 'waiting')
      order by p.status = 'approved' desc, p.access desc, p.sort, p.name`,
    terms: await tx<Term[]>`
      select t.id, t.name, t.started_at as "startedAt", t.ended_at as "endedAt", (select count(*)::int from term_people x where x.term_id = t.id) as people, t.started_at > now() - interval '60 days' as fresh
      from terms t order by t.started_at desc, t.ended_at desc nulls first`,
  }));
  const past = terms.filter((t) => t.endedAt), current = terms.find((t) => !t.endedAt);
  const list = people.map((p): HandoverPerson => ({
    id: p.id, name: p.name, approved: p.approved, role: atLeast(p.access, "lead") || p.title !== "Member", fourth: p.year === 4,
    about: [p.title === "Member" ? null : p.title, domainLabel(p.domain), yearLabel(p.year)].filter(Boolean).join(", ") || "Member",
    notReady: !p.approved ? "Not approved yet" : !p.signedIn ? "Hasn't signed in yet" : null,
  }));

  return (
    <>
      <PageHead title="Handover" line={current ? `This year is ${current.name}, open since ${showDay(current.startedAt)}.` : "Once a year, when a new team takes over."} />
      {current?.fresh && past.length > 0 && <Panel title="Just taken over?" line="Three things the site can't do for you."><NextSteps email={site.email} taking /></Panel>}
      <Split side={
        <>
          <Panel title="What it does">
            <ul className={styles.facts}>
              <li>Saves this year&apos;s team, with everyone&apos;s title.</li>
              <li>Turns the people who are leaving into alumni.</li>
              <li>Makes one person president.</li>
              <li>Everyone else, you too, becomes a member and moves up a year.</li>
              <li>Events, photos and records stay as they are.</li>
            </ul>
          </Panel>
          <Panel title="Past teams">
            <DataTable
              caption="Past teams"
              rows={past}
              rowKey={(t) => t.id}
              href={(t) => `/dashboard/handover/${t.id}`}
              columns={[{ head: "Year", cell: (t) => t.name }, { head: "People", cell: (t) => t.people, align: "end" }, { head: "Closed", cell: (t) => t.endedAt && showDay(t.endedAt) }]}
              empty={<Empty title="None yet">The first handover saves the first team here.</Empty>}
            />
          </Panel>
        </>
      }>
        <HandoverForm people={list} me={me.personId} used={terms.map((t) => t.name)} needsOld={!current} email={site.email} />
      </Split>
    </>
  );
}
