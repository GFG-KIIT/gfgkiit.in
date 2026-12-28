import { ActionForm, ButtonLink, DashField, DataTable, Empty, FilterSelect, LinkTabs, PageHead, Pager, Toolbar, oneParam, pageParam, showDay } from "@/components/dash";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { Due } from "@/components/dash-tasks/Due";
import { Move, TaskStatus, type TaskState } from "@/components/dash-tasks/Move";
import { eventPicks, owners, type Choice } from "@/components/dash-tasks/people";
import { domainsFor, forWhom, isDomain, isId, runsWork } from "@/components/dash-tasks/shared";
import { TaskFields } from "@/components/dash-tasks/TaskFields";
import bits from "@/components/dash-tasks/bits.module.css";
import { forChapter, isTop } from "@/lib/access";
import type { Tx } from "@/lib/db";
import { asMe, requireRoom } from "@/lib/session";
import { addTask } from "./actions";

export const metadata = { title: "Tasks" };
const PER = 40, DONE = 30;
type Task = { id: string; title: string; state: TaskState; domain: string | null; owner: string | null; mine: boolean; event: string | null; day: string | null; days: number | null; doneAt: Date | null; canMove: boolean };

export default async function TasksPage({ searchParams }: PageProps<"/dashboard/tasks">) {
  const me = await requireRoom("tasks");
  const top = isTop(me.access), everyone = forChapter(me), runs = domainsFor(me), lead = runsWork(me);
  /** An admin sees the lists of every domain they look after. The database decides which rows that is. */
  const many = runs.some((d) => d.value !== me.domain);
  const params = await searchParams;
  const show = oneParam(params.show), page = pageParam(params.page);
  const view = show === "domain" || (show === "all" && many) ? show : "mine";
  const event = isId(oneParam(params.event)) ? oneParam(params.event) : "";
  const domain = view === "all" && isDomain(oneParam(params.domain)) ? oneParam(params.domain) : "";

  const { open, done, counts, events, form } = await asMe(async (tx) => {
    const mine = tx`t.owner_id = ${me.personId}`, ours = tx`(t.domain = ${me.domain} or t.domain is null)`;
    const where = tx`${view === "mine" ? mine : view === "domain" ? ours : tx`true`} ${event ? tx`and t.event_id = ${event}` : tx``} ${domain ? tx`and t.domain = ${domain}` : tx``}`;
    const list = (which: ReturnType<Tx>, rest: ReturnType<Tx>) => tx<Task[]>`
      select t.id, t.title, t.state, t.domain, p.name as owner, coalesce(${mine}, false) as mine, e.title as event, t.due_on::text as day,
        t.due_on - (now() at time zone 'Asia/Kolkata')::date as days, t.done_at as "doneAt",
        (app.tends(t.domain) or t.owner_id = app.me()) is true as "canMove"
      from tasks t left join people p on p.id = t.owner_id left join events e on e.id = t.event_id
      where ${where} and ${which} ${rest}`;
    return {
      open: await list(tx`t.state <> 'done'`, tx`order by t.due_on nulls last, t.state desc, t.created_at, t.id limit ${PER} offset ${(page - 1) * PER}`),
      done: await list(tx`t.state = 'done'`, tx`order by t.done_at desc, t.id limit ${DONE}`),
      counts: (await tx<{ mine: number; ours: number; all: number; total: number; done: number }[]>`
        select count(*) filter (where ${mine} and t.state <> 'done')::int as mine, count(*) filter (where ${ours} and t.state <> 'done')::int as ours,
          count(*) filter (where t.state <> 'done')::int as all,
          count(*) filter (where ${where} and t.state <> 'done')::int as total, count(*) filter (where ${where} and t.state = 'done')::int as done
        from tasks t`)[0],
      events: await tx<Choice[]>`select e.id as value, e.title as label from events e where exists (select from tasks t where t.event_id = e.id) order by e.starts_at desc`,
      form: lead ? { domains: runs, everyone, people: await owners(tx, { domains: everyone ? null : runs.map((d) => d.value), first: me.domain }), events: await eventPicks(tx) } : null,
    };
  });

  /** Among your own domain's tasks, only the event and the ones for everyone need saying. */
  const about = (t: Task) => [view !== "all" && t.domain === me.domain ? null : forWhom(t.domain), t.event].filter(Boolean).join(", ") || null;
  const table = (rows: Task[], finished: boolean, empty: React.ReactNode) => (
    <DataTable
      caption={finished ? "Finished tasks" : "Tasks to do"}
      rows={rows}
      rowKey={(t) => t.id}
      href={(t) => `/dashboard/tasks/${t.id}`}
      columns={[
        { head: "Task", cell: (t) => t.title, width: "34%" },
        finished ? { head: "Finished", cell: (t) => t.doneAt && showDay(t.doneAt) } : { head: "Due", cell: (t) => <Due days={t.days} day={t.day} />, phone: "beside" },
        ...(view === "mine" ? [] : [{ head: "Who has it", cell: (t: Task) => (t.mine ? "You" : (t.owner ?? <span className={bits.quiet}>Nobody yet</span>)), width: "16%" }]),
        ...(rows.some(about) ? [{ head: "For", cell: about, width: "16%" }] : []),
        // A Start button already says it hasn't started, so only the started ones are marked.
        ...(!finished && rows.some((t) => t.state === "doing") ? [{ head: "State", cell: (t: Task) => t.state === "doing" && <TaskStatus state="doing" />, phone: "beside" as const }] : []),
      ]}
      actions={rows.some((t) => t.canMove) ? (t) => t.canMove && <Move id={t.id} title={t.title} state={t.state} /> : undefined}
      empty={empty}
    />
  );
  const home = view === "mine" ? "/dashboard/tasks" : `/dashboard/tasks?show=${view}`;
  return (
    <>
      <PageHead title="Tasks" line={lead ? "What needs doing, and who has it." : "Start a task when you pick it up, and mark it done when it is. Your lead sees both."} />
      {form && (
        <div className={bits.quick}>
          <ActionForm action={addTask} submit="Add" sending="Adding" resetOnOk defaults={{ domain: everyone ? "" : me.domain }}>
            <DashField label="Add a task" name="title" maxLength={140} autoComplete="off" placeholder="Print 40 name tags" enterKeyHint="done" />
            <details>
              <summary>Who, when and details</summary>
              <div><TaskFields {...form} /></div>
            </details>
          </ActionForm>
        </div>
      )}
      <Toolbar>
        <LinkTabs label="Whose tasks" param="show" items={[
          { value: "", label: "Mine", count: counts.mine },
          { value: "domain", label: me.domain ? forWhom(me.domain) : "Whole chapter", count: counts.ours },
          ...(many ? [{ value: "all", label: top ? "Everyone's" : "All I look after", count: counts.all }] : []),
        ]} />
        {view === "all" && <FilterSelect label="Domain" param="domain" all="All domains" options={runs} />}
        {(events.length > 0 || event) && <FilterSelect label="Event" param="event" all="Any event" options={events} />}
      </Toolbar>
      {table(open, false, page > 1 ? <PastEnd href={home} /> : event || domain
        ? <Empty title="Nothing left to do here" action={<ButtonLink look="clear" href={home}>Clear the filters</ButtonLink>}>No open task matches these filters.</Empty>
        : view === "mine"
          ? <Empty title="Nothing on your plate">{lead ? "Tasks you give yourself, or get from somebody else, show up here." : "When your lead gives you a task, it shows up here."}</Empty>
          : <Empty title="Nothing to do right now">{lead ? "Add a task above and give it to someone." : "Your lead hasn't added anything, or it's all done."}</Empty>)}
      <Pager total={counts.total} per={PER} />
      {counts.done > 0 && (
        <details className={bits.fold}>
          <summary>Done <span>{counts.done > DONE ? `last ${DONE} of ${counts.done}` : counts.done}</span></summary>
          {table(done, true, null)}
        </details>
      )}
    </>
  );
}
