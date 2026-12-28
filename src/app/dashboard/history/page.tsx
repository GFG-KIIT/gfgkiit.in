import Link from "next/link";
import { ButtonLink, Empty, FilterSelect, PageHead, Pager, Toolbar, oneParam, pageParam, showDay, showTime } from "@/components/dash";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { isId } from "@/components/dash-people/words";
import { asMe, requireRoom } from "@/lib/session";
import styles from "./history.module.css";
import { kinds, sentence, type Entry } from "./words";

export const metadata = { title: "Change history" };
const PER = 50;
type Row = Omit<Entry, "nobody"> & { id: string; at: Date; who: string | null; whoId: string | null; /** The one person or message it was about, if it still exists. */ to: string | null; total: number };

export default async function HistoryPage({ searchParams }: PageProps<"/dashboard/history">) {
  await requireRoom("history");
  const params = await searchParams;
  const by = oneParam(params.by), page = pageParam(params.page);
  const kind = kinds.find((k) => k.value === oneParam(params.kind));
  const { rows, people } = await asMe(async (tx) => ({
    // Twenty photos added in one go read better as one line than as twenty.
    rows: await tx<Row[]>`
      with bursts as (
        select max(h.id) as id, max(h.at) as at, h.person_id, h.table_name, h.action, h.changed, count(distinct h.row_id)::int as things,
          case when count(distinct h.row_id) > 1 then (array_agg(distinct h.label) filter (where h.label is not null))[1:3] else (array_agg(h.label order by h.id desc) filter (where h.label is not null))[1:1] end as labels, (array_agg(distinct h.row_id))[1:3] as keys, coalesce(bool_and(h.person_id::text = h.row_id), false) as self
        from history_log h
        where true ${kind ? tx`and h.table_name in ${tx(kind.tables)}` : tx``} ${by === "site" ? tx`and h.person_id is null` : isId(by) ? tx`and h.person_id = ${by}` : tx``}
        group by h.person_id, h.table_name, h.action, h.changed, date_trunc('minute', h.at)
      ), shown as (select *, count(*) over ()::int as total from bursts order by id desc limit ${PER} offset ${(page - 1) * PER})
      select s.id::text, s.at, s.person_id as "whoId", w.name as who, s.table_name as "table", s.action, s.changed, greatest(s.things, 1) as count, coalesce(s.labels, '{}') as labels, coalesce(s.keys, '{}') as keys, s.self, s.total,
        case when s.things = 1 and s.table_name = 'people' then (select '/dashboard/people/' || p.id from people p where p.id::text = s.keys[1])
             when s.things = 1 and s.table_name = 'messages' then (select '/dashboard/messages/' || m.id from messages m where m.id::text = s.keys[1]) end as "to"
      from shown s left join people w on w.id = s.person_id order by s.id desc`,
    people: await tx<{ value: string; label: string }[]>`select p.id as value, p.name as label from people p where exists (select from history_log h where h.person_id = p.id) order by p.name`,
  }));
  const days: { day: string; rows: Row[] }[] = [];
  for (const r of rows) {
    const day = showDay(r.at);
    if (days.at(-1)?.day !== day) days.push({ day, rows: [] });
    days.at(-1)!.rows.push(r);
  }
  const filtered = Boolean(kind || by);

  return (
    <>
      <PageHead title="Change history" line="Who changed what, and when. It never keeps the old or new words. “The site” means it happened by itself, or the person has since deleted their account." />
      <Toolbar>
        <FilterSelect label="Who" param="by" all="Everyone" options={[...people, { value: "site", label: "The site" }]} />
        <FilterSelect label="What" param="kind" all="Everything" options={kinds.map(({ value, label }) => ({ value, label }))} />
      </Toolbar>
      <div className={styles.paper}>
        {!days.length && (page > 1 ? <PastEnd href="/dashboard/history" /> : filtered
          ? <Empty title="Nothing matches that" action={<ButtonLink look="clear" href="/dashboard/history">Show everything</ButtonLink>}>Try another person, or another part of the site.</Empty>
          : <Empty title="No changes yet">Every change to people, events, photos and the rest shows up here.</Empty>)}
        {days.map(({ day, rows }) => (
          <section key={day} className={styles.day}>
            <h2>{day}</h2>
            <ol>
              {rows.map((r) => {
                const said = sentence({ ...r, nobody: r.whoId === null });
                return (
                  <li key={r.id}>
                    <time dateTime={r.at.toISOString()}>{showTime(r.at)}</time>
                    <p>{!said.alone && <strong>{r.who ?? "The site"} </strong>}{said.text}{r.to && <> <Link href={r.to}>See {r.table === "people" ? "their page" : "it"}</Link></>}</p>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
      <Pager total={rows[0]?.total ?? 0} per={PER} />
    </>
  );
}
