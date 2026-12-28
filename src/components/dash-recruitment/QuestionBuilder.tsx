"use client";
import { useRef, useState } from "react";
import { Button, DashCheck, DashField, FieldRow } from "@/components/dash";
import type { Question } from "@/components/join/words";
import s from "./recruitment.module.css";

const MOST = 12;
/** Goes inside an ActionForm. Submits one `q` per question, in order, and label-, hint-, max- and required- beside it. */
export function QuestionBuilder({ start }: { start: Question[] }) {
  const [list, setList] = useState(start);
  const box = useRef<HTMLElement>(null);
  const add = () => setList([...list, { id: `q${Date.now().toString(36)}`, label: "", hint: "", max: 600, required: true }]);
  const move = (i: number, by: number) => {
    const next = [...list];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setList(next);
  };
  const remove = (i: number) => {
    setList(list.filter((_, k) => k !== i));
    box.current?.querySelector<HTMLElement>("[data-add]")?.focus();
  };
  return (
    <section ref={box} className={s.questions} aria-label="Questions">
      <h2>Questions</h2>
      {list.map((q, i) => (
        <div key={q.id} className={s.question} role="group" aria-label={`Question ${i + 1}`}>
          <input type="hidden" name="q" value={q.id} />
          <DashField label={`Question ${i + 1}`} name={`label-${q.id}`} defaultValue={q.label} maxLength={160} autoFocus={!q.label} />
          <FieldRow>
            <DashField label="Hint under it" name={`hint-${q.id}`} defaultValue={q.hint} maxLength={200} optional />
            <DashField label="Longest answer, in characters" name={`max-${q.id}`} type="number" inputMode="numeric" min={20} max={2000} defaultValue={q.max} />
          </FieldRow>
          <DashCheck label="Needs an answer" name={`required-${q.id}`} defaultChecked={q.required} />
          <div className={s.questionEnd}>
            {i > 0 && <Button look="clear" small onClick={() => move(i, -1)}>Move up<span className="sr-only">: question {i + 1}</span></Button>}
            {i < list.length - 1 && <Button look="clear" small onClick={() => move(i, 1)}>Move down<span className="sr-only">: question {i + 1}</span></Button>}
            <Button look="quiet" small bad onClick={() => remove(i)}>Remove<span className="sr-only">: question {i + 1}</span></Button>
          </div>
        </div>
      ))}
      <div>
        {list.length < MOST ? <Button data-add look="clear" onClick={add}>Add a question</Button> : <p data-add tabIndex={-1}>Twelve is the most one drive can ask.</p>}
      </div>
    </section>
  );
}
