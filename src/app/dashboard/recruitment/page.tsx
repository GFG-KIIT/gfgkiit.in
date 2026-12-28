import { ButtonLink, DataTable, Empty, Fact, FactRow, PageHead, Panel, showDay } from "@/components/dash";
import type { DriveState } from "@/components/dash-recruitment/data";
import { base, driveDates, DriveStatus } from "@/components/dash-recruitment/parts";
import { isTop } from "@/lib/access";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Recruitment" };
type Row = DriveState & { id: string; slug: string; title: string; opensAt: Date; closesAt: Date; releasedAt: Date | null; people: number; unread: number; next: string | null; undecided: number; today: number };

export default async function RecruitmentPage() {
  const me = await requireRoom("recruitment");
  const top = isTop(me.access);
  const drives = await asMe((tx) => tx<Row[]>`
    select d.id, d.slug, d.title, d.opens_at as "opensAt", d.closes_at as "closesAt", d.released_at as "releasedAt", d.state,
      d.state = 'open' and now() >= d.opens_at and now() < d.closes_at as taking, now() >= d.closes_at as over,
      a.people, a.unread, a.next, a.undecided, a.today
    from drives d, lateral (
      select count(*)::int as people, count(*) filter (where s.score is null)::int as unread, count(*) filter (where coalesce(r.decision, 'undecided') = 'undecided')::int as undecided,
        (array_agg(x.id order by x.created_at, x.id) filter (where s.score is null))[1] as next,
        count(*) filter (where (t.starts_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date)::int as today
      from applications x
      left join scores s on s.application_id = x.id and s.by_person = app.me()
      left join reviews r on r.application_id = x.id
      left join slots t on t.id = x.slot_id
      where x.drive_id = d.id and x.stage <> 'withdrawn' and x.person_id <> (select app.me())) a
    order by d.closes_at desc, d.slug`);
  const running = drives.filter((d) => d.state !== "released"), done = drives.filter((d) => d.state === "released");
  return (
    <>
      <PageHead title="Recruitment" line={top ? "Read, talk, decide, and tell everyone on the same day." : "The people applying to your domain."} actions={top && <ButtonLink look={running.length ? "clear" : "solid"} href="/dashboard/recruitment/new">Plan a drive</ButtonLink>} />
      {running.map((d, i) => (
        <Panel key={d.id} title={d.title} line={driveDates(d)} actions={<DriveStatus drive={d} />}>
          {d.state === "draft" ? <p>Only the president and vice president can see it. Check the questions, then open it.</p> : (
            <FactRow>
              <Fact value={d.people}>{d.people === 1 ? "application" : "applications"}</Fact>
              <Fact value={d.unread}>for you to read</Fact>
              {d.today > 0 && <Fact value={d.today}>{d.today === 1 ? "interview today" : "interviews today"}</Fact>}
              {!d.taking && <Fact value={d.undecided}>undecided</Fact>}
            </FactRow>
          )}
          <div className="flex flex-wrap gap-2.5">
            {d.state === "draft" ? <ButtonLink look={i ? "clear" : "solid"} href={`${base(d)}/settings`}>Finish the draft</ButtonLink> : (
              <>
                {d.next && <ButtonLink look={i ? "clear" : "solid"} href={`${base(d)}/read/${d.next}`}>Read the next one</ButtonLink>}
                <ButtonLink look="clear" href={d.next ? base(d) : `${base(d)}?show=all`}>See the list</ButtonLink>
                {d.today > 0 && <ButtonLink look="clear" href={`${base(d)}/interviews`}>Today’s interviews</ButtonLink>}
                {!d.taking && d.people > 0 && <ButtonLink look="clear" href={`${base(d)}/results`}>Decide</ButtonLink>}
              </>
            )}
          </div>
        </Panel>
      ))}
      {!running.length && (
        <Panel>
          <Empty title="No drive is running" action={top && <ButtonLink look="clear" href="/join">See the public page</ButtonLink>}>
            {top ? "Plan one and it stays a draft until you open it. The public page says nothing is open." : "When the president opens one that takes people for your domain, the applications land here."}
          </Empty>
        </Panel>
      )}
      {done.length > 0 && (
        <DataTable
          caption="Finished drives"
          rows={done}
          rowKey={(d) => d.id}
          href={(d) => base(d)}
          columns={[
            { head: "Finished drives", cell: (d) => d.title },
            { head: "Applied", cell: (d) => d.people, align: "end" },
            { head: "Results went out", cell: (d) => d.releasedAt && showDay(d.releasedAt) },
          ]}
          empty={null}
        />
      )}
    </>
  );
}
