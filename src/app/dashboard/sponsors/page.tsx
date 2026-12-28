import { ActionForm, ButtonLink, DashField, DataTable, Empty, PageHead, Panel, SearchBox, Status, Toolbar, oneParam, showMoney, type Column } from "@/components/dash";
import { Rooms } from "@/components/dash-sponsors/Rooms";
import { keptPrivate, stageName, type Stage } from "@/components/dash-sponsors/shared";
import { Due } from "@/components/dash-tasks/Due";
import { contains } from "@/components/dash-tasks/shared";
import bits from "@/components/dash-tasks/bits.module.css";
import { asMe, requireRoom } from "@/lib/session";
import { addSponsor } from "./actions";

export const metadata = { title: "Sponsors" };
type Sponsor = { id: string; name: string; stage: Stage; owner: string | null; event: string | null; paise: string | null; inKind: string | null; next: string | null; day: string | null; days: number | null; owed: number };
/** The ones that are moving come first. */
const live: Stage[] = ["talking", "agreed", "asked", "to_ask"], over: Stage[] = ["done", "declined"];

export default async function SponsorsPage({ searchParams }: PageProps<"/dashboard/sponsors">) {
  await requireRoom("sponsors");
  const q = oneParam((await searchParams).q);
  const { rows, total, owed } = await asMe(async (tx) => ({
    rows: await tx<Sponsor[]>`
      select s.id, s.name, s.stage, p.name as owner, e.title as event, s.amount_paise as paise, s.in_kind as "inKind", s.next_step as next, s.next_on::text as day,
        s.next_on - (now() at time zone 'Asia/Kolkata')::date as days,
        (select count(*) from sponsor_promises x where x.sponsor_id = s.id and x.done_at is null)::int as owed
      from sponsors s left join people p on p.id = s.owner_id left join events e on e.id = s.event_id
      where ${q ? tx`s.name ilike ${contains(q)} or s.contact_name ilike ${contains(q)} or e.title ilike ${contains(q)}` : tx`true`}
      order by s.next_on nulls last, lower(s.name), s.id`,
    ...(await tx<{ total: number; owed: number }[]>`
      select (select count(*) from sponsors)::int as total, (select count(*) from sponsor_promises x join sponsors s on s.id = x.sponsor_id where x.done_at is null and s.stage <> 'declined')::int as owed`)[0],
  }));
  const late = rows.filter((s) => live.includes(s.stage) && s.days !== null && s.days < 0);
  const inStage = (stage: Stage) => rows.filter((s) => s.stage === stage && !late.includes(s));
  const table = (caption: string, list: Sponsor[], extra: Column<Sponsor>[] = []) => (
    <DataTable
      caption={caption}
      rows={list}
      rowKey={(s) => s.id}
      href={(s) => `/dashboard/sponsors/${s.id}`}
      columns={[
        { head: "Sponsor", cell: (s) => s.name, width: "22%" },
        ...extra,
        { head: "Next", cell: (s) => s.next ?? (live.includes(s.stage) ? <span className={bits.quiet}>Nothing planned</span> : null), width: "24%", loose: true },
        { head: "When", cell: (s) => live.includes(s.stage) && <Due days={s.days} day={s.day} />, phone: "beside", width: "16%" },
        { head: "Who", cell: (s) => s.owner, width: "14%" },
        { head: "Worth", cell: (s) => [s.paise && showMoney(s.paise), s.inKind].filter(Boolean).join(" and ") || null, width: "13%", loose: true },
        { head: "We owe", cell: (s) => (s.owed && s.stage !== "declined" ? `${s.owed} ${s.owed === 1 ? "promise" : "promises"}` : null), width: "11%" },
      ]}
      empty={null}
    />
  );
  const finished = over.map((stage) => ({ stage, list: inStage(stage) })).filter((g) => g.list.length);
  return (
    <>
      <PageHead title="Sponsors" line={keptPrivate} />
      <Toolbar>
        <Rooms sponsors={total} owed={owed} />
        {(total > 8 || q) && <SearchBox label="Search sponsors" />}
      </Toolbar>
      <div className={bits.quick}>
        <ActionForm action={addSponsor} submit="Add" sending="Adding" resetOnOk>
          <DashField label="Add a sponsor" name="name" maxLength={100} autoComplete="off" enterKeyHint="done" placeholder="Just the name for now" />
        </ActionForm>
      </div>
      {!rows.length && (
        <Panel>
          {q
            ? <Empty title="No sponsors match that" action={<ButtonLink look="clear" href="/dashboard/sponsors">Show all sponsors</ButtonLink>}>Try fewer letters.</Empty>
            : <Empty title="No sponsors yet">Add the first company worth asking. Then give it a next step and a date, so it can&apos;t be forgotten.</Empty>}
        </Panel>
      )}
      {late.length > 0 && <Panel title="Late" line="Their next step was due before today.">{table("Late sponsors", late, [{ head: "Stage", cell: (s) => <Status>{stageName[s.stage]}</Status> }])}</Panel>}
      {live.map((stage) => ({ stage, list: inStage(stage) })).filter((g) => g.list.length).map(({ stage, list }) => (
        <Panel key={stage} title={stageName[stage]}>{table(stageName[stage], list)}</Panel>
      ))}
      {finished.length > 0 && (
        <details className={bits.fold} open={Boolean(q)}>
          <summary>Finished and said no <span>{finished.reduce((n, g) => n + g.list.length, 0)}</span></summary>
          {table("Finished and declined sponsors", finished.flatMap((g) => g.list), [{ head: "Stage", cell: (s) => <Status tone={s.stage === "done" ? "good" : "plain"}>{stageName[s.stage]}</Status>, phone: "beside" }])}
        </details>
      )}
    </>
  );
}
