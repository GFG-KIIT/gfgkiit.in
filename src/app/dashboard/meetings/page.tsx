import { ButtonLink, DataTable, Empty, FilterSelect, LinkTabs, PageHead, Pager, SearchBox, Status, Toolbar, oneParam, pageParam } from "@/components/dash";
import { callLink, modeLabel, whenWords, type Mode } from "@/components/dash-meetings/words";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { contains, domainOptions, domainsFor, forWhom, isDomain, runsWork } from "@/components/dash-tasks/shared";
import { ADMIN, isTop } from "@/lib/access";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Meetings" };
const PER = 25;
type Meeting = { id: string; title: string; domain: string | null; at: Date; days: number; mode: Mode; place: string | null; link: string | null; came: number; minutes: "published" | "draft" | "none"; writes: boolean; total: number };

export default async function MeetingsPage({ searchParams }: PageProps<"/dashboard/meetings">) {
  const me = await requireRoom("meetings");
  const runs = domainsFor(me), sets = runsWork(me), writes = sets || me.domain === ADMIN;
  const params = await searchParams;
  const show = oneParam(params.show), q = oneParam(params.q), page = pageParam(params.page);
  const view = show === "past" || (show === "write" && writes) ? show : "";
  // An admin reads their own domain's meetings beside the ones they look after.
  const seen = domainOptions.filter((d) => d.value === me.domain || runs.some((r) => r.value === d.value));
  const asked = oneParam(params.domain), domain = isDomain(asked) && seen.some((d) => d.value === asked) ? asked : "";
  const { rows, owed } = await asMe(async (tx) => {
    // Today's meetings stay with the coming ones until the day is over, because that's when people need them. Once the minutes are in, it's history.
    const isPast = tx`(n.published_at is not null or m.starts_at < least(now() - interval '3 hours', date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'))`;
    // The same meetings app.domain_health() counts: over, not older than two months, and nothing in the history.
    const isOwed = tx`(m.starts_at + make_interval(mins => m.long) < now() and m.starts_at > now() - interval '60 days' and n.published_at is null and app.writes_minutes(m.id))`;
    const like = contains(q);
    return {
      rows: await tx<Meeting[]>`
        select m.id, m.title, m.domain, m.starts_at as at, m.mode, m.place, m.link,
          (m.starts_at at time zone 'Asia/Kolkata')::date - (now() at time zone 'Asia/Kolkata')::date as days,
          case when n.published_at is not null then 'published' when n.meeting_id is not null then 'draft' else 'none' end as minutes, app.writes_minutes(m.id) as writes,
          (select count(*) from meeting_people w where w.meeting_id = m.id)::int as came, count(*) over ()::int as total
        from meetings m left join minutes n on n.meeting_id = m.id
        where ${view === "write" ? isOwed : view === "past" ? isPast : tx`not (${isPast})`} ${domain ? tx`and m.domain = ${domain}` : tx``}
          ${q ? tx`and (m.title ilike ${like} or m.agenda ilike ${like} or n.discussed ilike ${like} or n.decided ilike ${like} or n.next_steps ilike ${like} or m.place ilike ${like})` : tx``}
        order by ${view ? tx`m.starts_at desc` : tx`m.starts_at`}, m.id limit ${PER} offset ${(page - 1) * PER}`,
      owed: writes ? (await tx<{ n: number }[]>`select count(*)::int as n from meetings m left join minutes n on n.meeting_id = m.id where ${isOwed}`)[0].n : 0,
    };
  });
  const home = `/dashboard/meetings${view ? `?show=${view}` : ""}`;
  return (
    <>
      <PageHead title="Meetings" line={isTop(me.access) ? "Every domain's meetings, and the ones for everyone." : seen.length > 1 ? "Meetings of the domains you look after, your own, and the ones for everyone." : me.domain ? `Meetings for ${forWhom(me.domain)}, and the ones for everyone.` : "Meetings for everyone."} actions={sets && <ButtonLink href={`/dashboard/meetings/new${domain ? `?domain=${domain}` : ""}`}>Set up a meeting</ButtonLink>} />
      <Toolbar>
        <LinkTabs label="Which meetings" param="show" items={[{ value: "", label: "Coming up" }, { value: "past", label: "History" }, ...(writes ? [{ value: "write", label: "Minutes to write", count: owed }] : [])]} />
        {seen.length > 1 && <FilterSelect label="Domain" param="domain" all="All domains" options={seen} />}
        {(view || q) && <SearchBox label="Search titles and minutes" />}
      </Toolbar>
      <DataTable
        caption={view === "write" ? "Meetings without minutes, newest first" : view ? "Past meetings, newest first" : "Meetings coming up, next one first"}
        rows={rows}
        rowKey={(m) => m.id}
        href={(m) => `/dashboard/meetings/${m.id}`}
        columns={[
          { head: "Meeting", cell: (m) => m.title, width: "34%" },
          { head: "When", cell: (m) => (m.days === 0 ? <Status tone="good">{whenWords(0, m.at)}</Status> : whenWords(m.days, m.at)) },
          ...(view ? [] : [{ head: "How", cell: (m: Meeting) => {
            const link = callLink(m.link);
            return <>{modeLabel(m.mode)}{m.place && `, ${m.place}`}{link && <>, <a href={link.href} target="_blank" rel="noopener noreferrer">{link.host}<span className="sr-only"> (opens the call for {m.title})</span></a></>}</>;
          }, loose: true }]),
          { head: "For", cell: (m) => forWhom(m.domain) },
          ...(view ? [
            { head: "Minutes", cell: (m: Meeting) => (m.minutes === "published" ? <Status tone="good">Ready to read</Status> : m.minutes === "draft" ? <Status tone="waiting">Draft</Status> : <Status>Not written yet</Status>), phone: "beside" as const },
            { head: "Came", cell: (m: Meeting) => m.came || null, align: "end" as const },
          ] : []),
        ]}
        empty={page > 1 ? <PastEnd href={home} /> : q || domain
          ? <Empty title="No meetings match that" action={<ButtonLink look="clear" href={home}>Show all of them</ButtonLink>}>Try fewer letters, or another domain.</Empty>
          : view === "write"
            ? <Empty title="No minutes to write">Every meeting of the last two months has its minutes in the history.</Empty>
            : view === "past"
              ? <Empty title="No past meetings yet">Once a meeting is over it stays here, with its minutes and who came.</Empty>
              : <Empty title="No meetings coming up">{sets ? "Set one up, and everyone it's for sees it here." : "When your lead sets one up, it shows up here."}</Empty>}
      />
      <Pager total={rows[0]?.total ?? 0} per={PER} />
    </>
  );
}
