# The dashboard kit

Everything comes from `@/components/dash`, except the pure helpers when you are in a `"use server"` file: take those from `@/components/dash/helpers`.

The dashboard is the workbench behind the site. Same paper, ink, type and one green, but calm: no metal, no motion for show, no card grids.

## Every room has three files

```
src/app/dashboard/tasks/page.tsx
src/app/dashboard/tasks/actions.ts
src/app/dashboard/tasks/loading.tsx     export { default } from "@/app/dashboard/loading";
```

`loading.tsx` is needed in **every** folder with a `page.tsx`, deeper ones too. Without it Next warns that the page blocks navigation.

1. `requireRoom("tasks")` is the first line of every page, before any data. It asks the one list of who may open which room, in `src/lib/access.ts`. A page deeper inside passes its own address too, so signing in comes back to it. The layout only keeps outsiders out; it does not run again between rooms.
   Add `requireAccess("core")` only where a page inside a room is for fewer people than the room.
2. The page returns a fragment. `<main>`, the width and the space between blocks are already there. Exactly one `PageHead`, so one `h1`.
3. Read and write with `asMe()`, so the database checks too.
4. Actions and downloads ask again with `mayEnter()`, because they can be called without the page. Actions return `ok()` or `failed()`, and never throw for something a person can fix.

## A list page

```tsx
// src/app/dashboard/tasks/page.tsx
import { ButtonLink, ConfirmButton, DataTable, Empty, InlineAction, LinkTabs, PageHead, Pager, SearchBox, Status, Toolbar, oneParam, pageParam, showDay } from "@/components/dash";
import { runsWork } from "@/components/dash-tasks/shared";
import { asMe, requireRoom } from "@/lib/session";
import { finishTask, removeTask } from "./actions";

export const metadata = { title: "Tasks" };
const PER = 25;
type Row = { id: string; title: string; owner: string | null; dueOn: Date | null; state: string; total: number };

export default async function TasksPage({ searchParams }: PageProps<"/dashboard/tasks">) {
  const me = await requireRoom("tasks");
  const runs = runsWork(me); // never show a button the database will refuse. Not atLeast("lead"): an admin is a member who runs a domain
  const params = await searchParams;
  const q = oneParam(params.q), done = oneParam(params.show) === "done", page = pageParam(params.page);
  const rows = await asMe((tx) => tx<Row[]>`
    select t.id, t.title, p.name as owner, t.due_on as "dueOn", t.state, count(*) over ()::int as total
    from tasks t left join people p on p.id = t.owner_id
    where (t.state = 'done') = ${done} and t.title ilike ${`%${q}%`}
    order by t.due_on nulls last, t.id limit ${PER} offset ${(page - 1) * PER}`);
  const total = rows[0]?.total ?? 0;
  return (
    <>
      <PageHead title="Tasks" line="What the chapter has promised to do, and who has it." actions={runs && <ButtonLink href="/dashboard/tasks/new">Add a task</ButtonLink>} />
      <Toolbar end={`${total} ${total === 1 ? "task" : "tasks"}`}>
        <LinkTabs label="Which tasks" param="show" items={[{ value: "", label: "To do" }, { value: "done", label: "Done" }]} />
        <SearchBox label="Search tasks" />
      </Toolbar>
      <DataTable
        caption="Tasks"
        rows={rows}
        rowKey={(t) => t.id}
        href={(t) => `/dashboard/tasks/${t.id}`}
        columns={[
          { head: "Task", cell: (t) => t.title },
          { head: "Who", cell: (t) => t.owner },
          { head: "Due", cell: (t) => t.dueOn && showDay(t.dueOn) },
          { head: "State", cell: (t) => <Status tone={t.state === "done" ? "good" : "waiting"}>{t.state === "done" ? "Done" : "To do"}</Status>, phone: "beside" },
        ]}
        actions={(t) => (
          <>
            {t.state !== "done" && <InlineAction action={finishTask} fields={{ id: t.id }} about={t.title}>Mark done</InlineAction>}
            {runs && <ConfirmButton action={removeTask} fields={{ id: t.id }} small about={t.title} label="Delete" title={`Delete ${t.title}?`} what="It disappears for everyone, along with its notes. This can't be undone." confirm="Delete the task" keep="Keep it" />}
          </>
        )}
        empty={q
          ? <Empty title="No tasks match that" action={<ButtonLink look="clear" href="/dashboard/tasks">Show all tasks</ButtonLink>}>Try fewer letters.</Empty>
          : <Empty title="Nothing to do yet">Add a task and give it to someone, and it shows up here.</Empty>}
      />
      <Pager total={total} per={PER} />
    </>
  );
}
```

## A form page and its actions

```tsx
// src/app/dashboard/tasks/new/page.tsx
import { ActionForm, ButtonLink, DashDateTime, DashField, DashLines, DashSelect, FieldRow, PageHead, Panel } from "@/components/dash";
import { notFound } from "next/navigation";
import { domainsFor, runsWork } from "@/components/dash-tasks/shared";
import { requireRoom } from "@/lib/session";
import { addTask } from "../actions";

export const metadata = { title: "Add a task" };

export default async function NewTaskPage() {
  const me = await requireRoom("tasks", "/dashboard/tasks/new");
  if (!runsWork(me)) notFound();
  return (
    <>
      <PageHead back={{ href: "/dashboard/tasks", label: "tasks" }} title="Add a task" />
      <Panel>
        <ActionForm action={addTask} submit="Add the task" sending="Adding" defaults={{ domain: me.domain }} also={<ButtonLink look="quiet" href="/dashboard/tasks">Cancel</ButtonLink>}>
          <DashField label="What needs doing" name="title" maxLength={140} />
          <FieldRow>
            <DashSelect label="Domain" name="domain" options={domainsFor(me)} />
            <DashDateTime label="Due" name="due" optional />
          </FieldRow>
          <DashLines label="Steps" name="steps" optional />
        </ActionForm>
      </Panel>
    </>
  );
}
```

```ts
// src/app/dashboard/tasks/actions.ts
"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { text, toLines } from "@/components/dash/helpers";
import { runsWork } from "@/components/dash-tasks/shared";
import { failed, ok, type ActionState } from "@/lib/action";
import { reason } from "@/lib/db";
import { asMe, getMe } from "@/lib/session";

export async function addTask(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me || !runsWork(me)) return failed("Only whoever looks after a domain can add tasks.");

  const values = { title: text(data, "title"), domain: text(data, "domain"), due: text(data, "due"), steps: text(data, "steps") };
  const errors: Record<string, string> = {};
  if (!values.title) errors.title = "Say what needs doing.";
  if (!values.domain) errors.domain = "Pick a domain.";
  if (Object.keys(errors).length) return failed("Not added yet. Check the fields marked in red.", values, errors);

  try {
    await asMe((tx) => tx`insert into tasks (title, domain, due_on, details) values (${values.title}, ${values.domain}, ${values.due.slice(0, 10) || null}, ${toLines(values.steps).join("\n") || null})`);
  } catch (error) {
    return failed(reason(error) === "not_allowed" ? "You can only add tasks for a domain you look after." : "The task wasn't added. Try again.", values);
  }
  revalidatePath("/dashboard/tasks");
  redirect("/dashboard/tasks"); // outside the try, because redirect works by throwing
}

export async function finishTask(_: ActionState, data: FormData): Promise<ActionState> {
  try {
    const rows = await asMe((tx) => tx`update tasks set state = 'done' where id = ${text(data, "id")} returning id`);
    if (!rows.length) return failed("That task isn't yours to change, or it's gone.");
  } catch {
    return failed("That didn't save. Try again.");
  }
  revalidatePath("/dashboard/tasks");
  return ok("Marked done.");
}

export async function removeTask(_: ActionState, data: FormData): Promise<ActionState> {
  try {
    const rows = await asMe((tx) => tx`delete from tasks where id = ${text(data, "id")} returning id`);
    if (!rows.length) return failed("You can't delete that task, or it's already gone.");
  } catch {
    return failed("The task wasn't deleted. Try again.");
  }
  revalidatePath("/dashboard/tasks");
  return ok("Task deleted.");
}
```

## Which part for what

| You need | Use | Good to know |
|---|---|---|
| Title of the page | `PageHead` | `back` for pages inside a room. One solid button at most |
| A list | `DataTable` | Server components only, because its props are functions. First column names the row. Brings its own paper: no `Panel` around it. Give a `Status` column `phone: "beside"`, and drop spare columns with `phone: "hide"`. Mark emails and other text without spaces `loose` |
| A form or a group of facts | `Panel`, `Pairs` | `Split` puts a side column next to it. On phones it comes last, or first with `sideFirst` |
| A few numbers | `FactRow` with `Fact` | `<Fact value={42}>coming</Fact>`. Never big number tiles |
| Up to five views of a list | `LinkTabs` | `param` for one page, `href` items for separate pages, which are underlined instead of pills |
| A longer filter | `FilterSelect` | Changes one search param |
| Nothing to show | `Empty` | Say what to do next. Add `whole` when it is the entire page |
| A warning before acting | `Note` | One sentence |
| Something easy to undo | `InlineAction` | Its answer appears at the bottom of the screen |
| Something hard to undo | `ConfirmButton` | `what` says exactly what happens and to whom. Dash fields can go inside, such as a reason. Never inside an `ActionForm`, because forms can't nest |
| Two ways to finish a form | `buttons` with `SubmitButton` | `<SubmitButton name="then" value="publish">` |
| A form that's drawn anew once it works, by a `key` that changes | `ActionForm` with `aloud` | Its answer appears at the bottom of the screen, because one inside the form would go with it |
| Something two people may edit at once | `ActionForm` with `seen` | A hash of what the form was filled from. The action compares it and answers with the new one as `data.seen`. For notes, `saveOver()` in `src/lib/notes.ts` does it |
| A message from your own client code | `say("Checked in.")` | `say(text, "bad")` stays until closed |

## Forms

- Fields find their starting value (`defaults`) and their error (`errors` from the action) by `name`. Nothing to wire up.
- `defaults` and `fields` are sent to the browser. Pass the few values the form shows, never a whole database row.
- What someone typed stays put after an error, chosen files included. After success the form keeps its values too, unless you set `resetOnOk`.
- Fields are required unless marked `optional`. That only labels them: the action does the checking.
- Error messages say how to fix it: "Say where it is", not "Invalid input".
- A lost connection or a crash becomes a message in the form. You don't need to handle it.
- `DashDateTime` always means Indian time and submits `2027-01-09T17:30:00+05:30`. For a date alone use `<DashField type="date">`.
- `DashCheck` submits `"on"` or nothing: `text(data, "food") === "on"`.

## Words and looks

- Sentence case, nothing under 15px, no label above a title, no capitals for emphasis.
- Buttons are a verb and its object: "Add a task", not "Submit".
- One `solid` button per view, `clear` for the rest, `quiet` for a way out. `bad` for removing and cancelling.
- `Status` tones: `good` is finished or live, `waiting` needs someone, `bad` went wrong, `plain` is everything else. The words must make sense without the colour.
- Show times with `showWhen`, `showDay` and `showTime`, and money with `showMoney(paise)`, so every room reads the same.
- If you need your own CSS, make a module next to your page and use the tokens in `globals.css`. Don't edit the kit's.
