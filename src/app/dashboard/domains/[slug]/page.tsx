import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, ButtonLink, DashSelect, Fact, FactRow, InlineAction, PageHead, Panel, Split, Status, SubmitButton, showDay } from "@/components/dash";
import { healthOf, troubles } from "@/components/dash-domains/health";
import styles from "@/components/dash-domains/domains.module.css";
import { modeLabel, whenWords, type Mode } from "@/components/dash-meetings/words";
import { Due } from "@/components/dash-tasks/Due";
import { domainsFor, forWhom, isDomain } from "@/components/dash-tasks/shared";
import { ADMIN, headsAdmins, isTop, mayEnter } from "@/lib/access";
import { asMe, requireRoom } from "@/lib/session";
import { assignAdmin, removeAdmin } from "../actions";

export const metadata = { title: "Domain" };
type Meeting = { id: string; title: string; at: Date; days: number; mode: Mode; minutes: "published" | "draft" | "none" };
type Task = { id: string; title: string; owner: string | null; day: string | null; days: number | null };
type Person = { id: string; name: string; title: string; lead: boolean };

/** One domain on one page: is it fine, what's next, and who is in it. For its lead, its admins and the president. */
export default async function DomainPage({ params }: PageProps<"/dashboard/domains/[slug]">) {
  const { slug } = await params;
  const me = await requireRoom("domains", `/dashboard/domains/${isDomain(slug) ? slug : ""}`);
  const mine = domainsFor(me);
  if (!mine.some((d) => d.value === slug)) notFound();
  const heads = headsAdmins(me) && slug !== ADMIN, reads = mayEnter(me, "people");
  /** People shows a lead their own domain only, so a link there would lead an admin nowhere. */
  const sees = isTop(me.access) || (reads && slug === me.domain);
  const { health: h, coming, past, tasks, people, admins, free } = await asMe(async (tx) => {
    const meetings = (which: ReturnType<typeof tx>, rest: ReturnType<typeof tx>) => tx<Meeting[]>`
      select m.id, m.title, m.starts_at as at, m.mode, (m.starts_at at time zone 'Asia/Kolkata')::date - (now() at time zone 'Asia/Kolkata')::date as days,
        case when n.published_at is not null then 'published' when n.meeting_id is not null then 'draft' else 'none' end as minutes
      from meetings m left join minutes n on n.meeting_id = m.id where m.domain = ${slug} and ${which} ${rest}`;
    return {
      health: (await healthOf(tx, [slug]))[0],
      coming: await meetings(tx`m.starts_at + make_interval(mins => m.long) >= now()`, tx`order by m.starts_at limit 4`),
      past: await meetings(tx`m.starts_at + make_interval(mins => m.long) < now()`, tx`order by m.starts_at desc limit 6`),
      tasks: await tx<Task[]>`
        select t.id, t.title, p.name as owner, t.due_on::text as day, t.due_on - (now() at time zone 'Asia/Kolkata')::date as days
        from tasks t left join people p on p.id = t.owner_id where t.domain = ${slug} and t.state <> 'done' order by t.due_on nulls last, t.created_at limit 6`,
      people: await tx<Person[]>`select id, name, role_title as title, access = 'lead' as lead from people where status = 'approved' and domain = ${slug} order by access desc, sort, name`,
      admins: await tx<{ id: string; name: string }[]>`select p.id, p.name from domain_admins a join people p on p.id = a.person_id where a.domain = ${slug} order by a.created_at`,
      free: heads ? await tx<{ value: string; label: string }[]>`
        select p.id as value, p.name || case when n.n = 0 then '' else ', has ' || n.n || case when n.n = 1 then ' domain' else ' domains' end end as label
        from people p cross join lateral (select count(*)::int as n from domain_admins a where a.person_id = p.id) n
        where p.status = 'approved' and p.domain = ${ADMIN} and not exists (select from domain_admins a where a.person_id = p.id and a.domain = ${slug}) order by n.n, p.name` : [],
    };
  });
  if (!h) notFound();
  const allTasks = mine.length > 1 || slug !== me.domain ? `/dashboard/tasks?show=all&domain=${slug}` : "/dashboard/tasks?show=domain";
  const all = troubles(h, allTasks), leads = people.filter((p) => p.lead);
  const list = (items: Meeting[], over: boolean) => (
    <ul className={styles.rows}>
      {items.map((m) => (
        <li key={m.id}>
          <Link href={`/dashboard/meetings/${m.id}`}><strong>{m.title}</strong><span>{whenWords(m.days, m.at)}{over ? "" : `, ${modeLabel(m.mode).toLowerCase()}`}</span></Link>
          {over && (m.minutes === "published" ? <Status tone="good">Minutes ready</Status> : <Status tone="waiting">{m.minutes === "draft" ? "Draft minutes" : "No minutes"}</Status>)}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <PageHead
        back={mine.length > 1 ? { href: "/dashboard/domains", label: "domains" } : undefined}
        title={forWhom(slug)}
        line={leads.length ? `Led by ${leads.map((p) => p.name).join(" and ")}.` : "Nobody leads it yet."}
        actions={<ButtonLink href={`/dashboard/meetings/new?domain=${slug}`}>Set up a meeting</ButtonLink>}
      />
      <FactRow>
        <Fact value={h.members}>{h.members === 1 ? "member" : "members"}</Fact>
        <Fact value={h.openTasks}>open {h.openTasks === 1 ? "task" : "tasks"}</Fact>
        <Fact value={h.waiting}>waiting for an answer</Fact>
        {slug !== ADMIN && <Fact value={h.comingEvents}>{h.comingEvents === 1 ? "event" : "events"} coming up</Fact>}
        {h.draftEvents > 0 && <Fact value={h.draftEvents}>in draft</Fact>}
      </FactRow>
      <Split side={
        <>
          {slug !== ADMIN && (
            <Panel title="Who looks after it" line="One or two people from Administration.">
              {admins.length ? (
                <ul className={styles.rows}>
                  {admins.map((a) => (
                    <li key={a.id}>
                      <span><strong>{a.name}{a.id === me.personId && " (you)"}</strong></span>
                      {heads && <InlineAction action={removeAdmin} fields={{ domain: slug, person: a.id }} look="quiet" about={a.name} sending="Taking off">Take off</InlineAction>}
                    </li>
                  ))}
                </ul>
              ) : <p className={styles.quiet}>Nobody yet.{!heads && " The Administration lead assigns them."}</p>}
              {heads && admins.length < 2 && (free.length
                ? <ActionForm key={admins.length} aloud action={assignAdmin} fields={{ domain: slug }} buttons={<SubmitButton look="clear" sending="Assigning">Assign them</SubmitButton>}><DashSelect label={admins.length ? "Add a second one" : "Assign an admin"} name="person" options={free} /></ActionForm>
                : <p className={styles.quiet}>There&apos;s nobody {admins.length ? "else " : ""}in Administration to assign. Approve someone who applied to it, or move a member there from their page.</p>)}
            </Panel>
          )}
          <Panel title="Members">
            {people.length ? <ul className={styles.names}>{people.map((p) => <li key={p.id}>{sees ? <Link href={`/dashboard/people/${p.id}`}>{p.name}</Link> : p.name}{p.title !== "Member" && <span>{p.title}</span>}</li>)}</ul> : <p className={styles.quiet}>Nobody yet.</p>}
          </Panel>
        </>
      }>
        <Panel title={all.length ? "Needs a look" : "Everything is fine"} line={all.length ? undefined : "It has a lead, nothing is late, nobody has waited a week for an answer, and every recent meeting has its minutes."}>
          {all.length > 0 && (
            <ul className={styles.rows}>
              {all.map((t) => (
                <li key={t.text}>
                  <span><strong>{t.text}</strong></span>
                  {(sees || !t.href.startsWith("/dashboard/people")) && <Link href={t.href} className={styles.go}>{t.go}<ChevronRight size={18} aria-hidden="true" /></Link>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Meetings coming up">
          {coming.length ? list(coming, false) : <p className={styles.quiet}>None planned.{h.lastMeeting && ` The last one was on ${showDay(h.lastMeeting)}.`}</p>}
        </Panel>
        <Panel title="Meetings so far" actions={past.length > 0 && <ButtonLink look="clear" small href={`/dashboard/meetings?show=past&domain=${slug}`}>See them all</ButtonLink>}>
          {past.length ? list(past, true) : <p className={styles.quiet}>None yet.</p>}
        </Panel>
        <Panel title="Open tasks" actions={<ButtonLink look="clear" small href={allTasks}>{tasks.length ? "See them all" : "Add one"}</ButtonLink>}>
          {tasks.length ? (
            <ul className={styles.rows}>{tasks.map((t) => <li key={t.id}><Link href={`/dashboard/tasks/${t.id}`}><strong>{t.title}</strong><span>{t.owner ?? "Nobody has it yet"}</span></Link><Due days={t.days} day={t.day} /></li>)}</ul>
          ) : <p className={styles.quiet}>None. All done, or nothing was added.</p>}
        </Panel>
      </Split>
    </>
  );
}
