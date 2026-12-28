import { notFound } from "next/navigation";
import { ActionForm, ConfirmButton, DashField, PageHead, Pairs, Panel, showDay } from "@/components/dash";
import { Due } from "@/components/dash-tasks/Due";
import { Move, TaskStatus, type TaskState } from "@/components/dash-tasks/Move";
import { eventPicks, HIDDEN_EVENT, owners } from "@/components/dash-tasks/people";
import { domainsFor, forWhom, isId } from "@/components/dash-tasks/shared";
import { TaskFields } from "@/components/dash-tasks/TaskFields";
import bits from "@/components/dash-tasks/bits.module.css";
import { forChapter } from "@/lib/access";
import { asMe, requireRoom } from "@/lib/session";
import { editTask, removeTask } from "../actions";

export const metadata = { title: "Task" };
type Task = { title: string; details: string | null; state: TaskState; domain: string | null; ownerId: string | null; owner: string | null; eventId: string | null; event: string | null; day: string | null; days: number | null; addedBy: string | null; addedAt: Date; doneAt: Date | null; canMove: boolean; canEdit: boolean };

export default async function TaskPage({ params }: PageProps<"/dashboard/tasks/[id]">) {
  const { id } = await params;
  const me = await requireRoom("tasks", `/dashboard/tasks/${id}`);
  if (!isId(id)) notFound();
  const everyone = forChapter(me), runs = domainsFor(me);
  const found = await asMe(async (tx) => {
    const [task] = await tx<Task[]>`
      select t.title, t.details, t.state, t.domain, t.owner_id as "ownerId", p.name as owner, t.event_id as "eventId", e.title as event, t.due_on::text as day,
        t.due_on - (now() at time zone 'Asia/Kolkata')::date as days, a.name as "addedBy", t.created_at as "addedAt", t.done_at as "doneAt",
        (app.tends(t.domain) or t.owner_id = app.me()) is true as "canMove", app.tends(t.domain) as "canEdit"
      from tasks t left join people p on p.id = t.owner_id left join people a on a.id = t.created_by left join events e on e.id = t.event_id
      where t.id = ${id}`;
    if (!task) return null;
    const picks = task.canEdit ? { people: await owners(tx, { domains: everyone ? null : runs.map((d) => d.value), first: task.domain, keep: task.ownerId }), events: await eventPicks(tx, task.eventId) } : null;
    return { task, picks };
  });
  if (!found) notFound();
  const { task, picks } = found;
  return (
    <>
      <PageHead back={{ href: "/dashboard/tasks", label: "tasks" }} title={task.title} actions={task.canMove && <Move id={id} title={task.title} state={task.state} back />} />
      <Panel>
        <Pairs items={[
          { label: "State", value: <TaskStatus state={task.state} /> },
          { label: "Due", value: task.state === "done" || (task.days ?? 0) > 6 ? task.day && showDay(task.day) : task.day && <><Due days={task.days} day={task.day} /> ({showDay(task.day)})</> },
          { label: "Who has it", value: task.ownerId === me.personId ? "You" : (task.owner ?? "Nobody yet") },
          { label: "For", value: forWhom(task.domain) },
          { label: "Event", value: task.event ?? (task.eventId && HIDDEN_EVENT) },
          { label: "Added", value: `${showDay(task.addedAt)}${task.addedBy ? ` by ${task.addedBy}` : ""}` },
          { label: "Finished", value: task.doneAt && showDay(task.doneAt) },
        ]} />
        {task.details && <p className={bits.written}>{task.details}</p>}
      </Panel>
      {picks && (
        <Panel title="Change it" actions={<ConfirmButton action={removeTask} fields={{ id }} look="quiet" small label="Delete the task" title={`Delete "${task.title}"?`} what="It disappears for everyone, along with its details. This can't be undone." confirm="Delete the task" keep="Keep it" />}>
          <ActionForm action={editTask} fields={{ id }} submit="Save the task" defaults={{ title: task.title, owner: task.ownerId, due: task.day, domain: task.domain, event: task.eventId, details: task.details }}>
            <DashField label="What needs doing" name="title" maxLength={140} />
            <TaskFields {...picks} domains={runs} everyone={everyone} />
          </ActionForm>
        </Panel>
      )}
    </>
  );
}
