import { InlineAction, Status } from "@/components/dash";
import { moveTask } from "@/app/dashboard/tasks/actions";

export type TaskState = "todo" | "doing" | "done";
export const TaskStatus = ({ state }: { state: TaskState }) => <Status tone={state === "done" ? "good" : state === "doing" ? "waiting" : "plain"}>{{ todo: "Not started", doing: "Doing", done: "Done" }[state]}</Status>;

/** One tap to the next step. Only show it to someone the database will let through. */
export function Move({ id, title, state, back }: { id: string; title: string; state: TaskState; /** Also offer the way back from doing. */ back?: boolean }) {
  const to = (next: TaskState, words: string, look: "solid" | "clear" = "clear") => <InlineAction key={next} action={moveTask} fields={{ id, to: next }} about={title} look={look}>{words}</InlineAction>;
  if (state === "done") return to("doing", "Not done after all");
  return (
    <>
      {state === "todo" ? to("doing", "Start") : back && to("todo", "Not started after all")}
      {to("done", "Done")}
    </>
  );
}
