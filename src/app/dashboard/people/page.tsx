import { Avatar, ButtonLink, DataTable, Empty, FilterSelect, InlineAction, LinkTabs, PageHead, Pager, Panel, SearchBox, Status, Toolbar, oneParam, pageParam, showDay, type Column } from "@/components/dash";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { WaitingList } from "@/components/dash-people/WaitingList";
import styles from "@/components/dash-people/people.module.css";
import { asSeen, domainLabel, domainOptions, justAnswered, mayChange, mayUndo, yearLabel } from "@/components/dash-people/words";
import { accessName, isTop, type Access } from "@/lib/access";
import type { Tx } from "@/lib/db";
import { asMe, requireRoom } from "@/lib/session";
import { bringBack, letApply, openApplications, putBack } from "./actions";

export const metadata = { title: "People" };
const PER = 40;
const views = ["", "members", "team", "alumni", "declined", "accounts"] as const;
type View = (typeof views)[number];
type Row = { id: string; name: string; avatar: string | null; domain: string | null; year: number | null; title: string; access: Access; email: string | null; createdAt: Date; seen: string; status: string; justAnswered: boolean; mayApply: boolean; askedAt: Date | null; why: string | null; made: string | null; total: number };
type Counts = { waiting: number; members: number; team: number; alumni: number; declined: number; accounts: number };

const inView = (tx: Tx, view: View) => {
  if (view === "members") return tx`p.status = 'approved' and p.access <= 'member'`;
  if (view === "team") return tx`p.status = 'approved' and p.access > 'member'`;
  if (view === "accounts") return tx`p.status in ('new', 'student')`;
  return tx`p.status = ${view || "waiting"}`;
};

export default async function PeoplePage({ searchParams }: PageProps<"/dashboard/people">) {
  const me = await requireRoom("people");
  const top = isTop(me.access);
  const params = await searchParams;
  const q = oneParam(params.q), page = pageParam(params.page), show = oneParam(params.show);
  const view = views.find((v) => v === show && (v !== "accounts" || top)) ?? "";
  // A lead's list is always their own domain, whatever the address says.
  const domain = top ? oneParam(params.domain) : (me.domain ?? "none");
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;

  const { rows, counts, open } = await asMe(async (tx) => {
    const here = domain ? tx`and p.domain = ${domain}` : tx``;
    // Row level security leaves the email empty for leads. Not asking for it says so twice.
    const email = top ? tx`v.email` : tx`null`;
    const rows = await tx<Row[]>`
      select p.id, p.name, p.avatar, p.domain, p.year, p.role_title as title, p.access, ${email} as email, p.created_at as "createdAt", ${asSeen(tx)} as seen, p.status, p.may_apply as "mayApply", ${justAnswered(tx)} as "justAnswered", r.asked_at as "askedAt", r.why, r.made, count(*) over ()::int as total
      from people p left join people_private v on v.person_id = p.id left join member_requests r on r.person_id = p.id
      where ${inView(tx, view)} ${here} and (p.name ilike ${like} or p.role_title ilike ${like} ${top ? tx`or v.email ilike ${like}` : tx``})
      order by ${view === "" ? tx`r.asked_at nulls first, p.id` : view === "accounts" ? tx`p.created_at desc, p.id` : view === "team" ? tx`p.access desc, p.sort, p.name, p.id` : tx`p.name, p.id`}
      limit ${PER} offset ${(page - 1) * PER}`;
    const [counts] = await tx<Counts[]>`
      select count(*) filter (where status = 'waiting')::int as waiting, count(*) filter (where status = 'approved' and access <= 'member')::int as members, count(*) filter (where status = 'approved' and access > 'member')::int as team,
        count(*) filter (where status = 'alumni')::int as alumni, count(*) filter (where status = 'declined')::int as declined, count(*) filter (where status in ('new', 'student'))::int as accounts
      from people p where true ${here}`;
    const [{ open }] = await tx<{ open: boolean }[]>`select open_to_everyone as open from membership`;
    return { rows, counts, open };
  });
  const total = rows[0]?.total ?? 0;
  const filtered = Boolean(q || (top && domain));
  const clear = `/dashboard/people${view ? `?show=${view}` : ""}`;

  const undo = (p: Row) => <InlineAction action={putBack} fields={{ ids: p.id }} about={p.name}>Put back in waiting</InlineAction>;

  const columns: Column<Row>[] = [
    { head: "Name", cell: (p) => <span className={styles.who}><Avatar name={p.name} src={p.avatar} />{p.name}</span> },
    ...(view === "team" || view === "members" ? [{ head: "Title", cell: (p: Row) => p.title }] : []),
    ...(top && view !== "accounts" ? [{ head: "Domain", cell: (p: Row) => domainLabel(p.domain) }] : []),
    { head: "Year", cell: (p) => yearLabel(p.year) },
    ...(view === "team" ? [{ head: "Access", cell: (p: Row) => <Status>{accessName[p.access]}</Status>, phone: "beside" as const }] : []),
    ...(view === "accounts" ? [{ head: "Email", cell: (p: Row) => p.email, loose: true }, { head: "Signed in", cell: (p: Row) => showDay(p.createdAt) }] : []),
  ];

  return (
    <>
      <PageHead
        title="People"
        line={top ? "Anyone at KIIT can have an account. You decide who becomes a member, and so can each domain's lead for their own domain." : `Everyone in ${domainLabel(me.domain) ?? "your domain"}. You decide who joins it.`}
        actions={top && <ButtonLink href="/dashboard/people/add">Add people</ButtonLink>}
      />
      <LinkTabs label="Which people" param="show" items={[
        { value: "", label: "Applied", count: counts.waiting },
        { value: "members", label: "Members", count: counts.members },
        { value: "team", label: "Team", count: counts.team },
        { value: "alumni", label: "Alumni", count: counts.alumni },
        { value: "declined", label: "Declined", count: counts.declined },
        ...(top ? [{ value: "accounts", label: "Just accounts", count: counts.accounts }] : []),
      ]} />
      {(view === "" || view === "accounts") && top && (
        <Panel
          title={open ? "Applications are open" : "Applications are closed"}
          line={open ? "Any KIIT student can apply to be a member on /join." : "Only people you pick can apply. Find them under Just accounts and press “Let them apply”."}
          actions={<InlineAction action={openApplications} fields={{ open: open ? "no" : "yes" }} sending={open ? "Closing" : "Opening"}>{open ? "Close applications" : "Open them to everyone"}</InlineAction>}
        >{null}</Panel>
      )}
      <Toolbar end={top && total > 0 && !q && <ButtonLink look="quiet" small prefetch={false} download href={`/dashboard/downloads/people.csv?show=${view || "waiting"}${domain ? `&domain=${domain}` : ""}`}>Download with emails</ButtonLink>}>
        <SearchBox label={top ? "Search by name, title or email" : "Search by name or title"} />
        {top && <FilterSelect label="Domain" param="domain" all="All domains" options={domainOptions} />}
      </Toolbar>
      {view === "" ? (
        <WaitingList
          key={`${q}|${domain}|${page}`}
          rows={rows.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, about: [top && (domainLabel(p.domain) ?? "No domain yet"), yearLabel(p.year), p.askedAt && `applied ${showDay(p.askedAt)}`].filter(Boolean).join(", "), email: p.email, why: p.why, made: p.made, ready: p.domain !== null, seen: p.seen, at: p.createdAt.getTime() }))}
          empty={page > 1 ? <PastEnd href={clear} /> : filtered
            ? <Empty title="Nobody who applied matches that" action={<ButtonLink look="clear" href={clear}>Show everyone who applied</ButtonLink>}>Try fewer letters{top ? ", or another domain" : ""}.</Empty>
            : <Empty title="Nobody is waiting">{top ? "When someone applies to be a member, you approve or decline them here."  : "When someone applies to your domain, you approve or decline them here."}</Empty>}
        />
      ) : (
        <DataTable
          caption="People"
          rows={rows}
          rowKey={(p) => p.id}
          href={(p) => `/dashboard/people/${p.id}`}
          columns={columns}
          actions={!top ? (rows.some((p) => mayUndo(me, p)) ? (p) => mayUndo(me, p) && undo(p) : undefined) : view === "accounts" ? (open ? undefined : (p) => (
            <InlineAction action={letApply} fields={{ id: p.id, may: p.mayApply ? "no" : "yes" }} look={p.mayApply ? "quiet" : "clear"} about={p.name}>{p.mayApply ? "Don't let them apply" : "Let them apply"}</InlineAction>
          )) : view === "alumni" || view === "declined" ? (p) => mayChange(me, p) && (
            view === "alumni"
              ? <InlineAction action={bringBack} fields={{ id: p.id }} about={p.name}>Bring back</InlineAction>
              : undo(p)
          ) : undefined}
          empty={page > 1 ? <PastEnd href={clear} /> : filtered
            ? <Empty title="Nobody matches that" action={<ButtonLink look="clear" href={clear}>Clear the filters</ButtonLink>}>Try fewer letters, or look under another tab.</Empty>
            : <Empty title={{ members: "No members yet", team: "No team yet", alumni: "No alumni yet", declined: "Nobody has been declined", accounts: "Nobody has just an account" }[view]}>
                {{ members: "Whoever gets approved shows up here.", team: "The president and vice president give access on a member's page.", alumni: !top ? "The president and vice president mark people as alumni when they graduate." : me.access === "president" ? "Mark someone as alumni on their page when they graduate, or do everyone at once in Handover." : "Mark someone as alumni on their page when they graduate.", declined: top ? "Someone declined by mistake can be put back from here." : "If you decline someone by mistake, you can put them back from here for an hour.", accounts: "Students who sign in without applying show up here." }[view]}
              </Empty>}
        />
      )}
      <Pager total={total} per={PER} />
    </>
  );
}
