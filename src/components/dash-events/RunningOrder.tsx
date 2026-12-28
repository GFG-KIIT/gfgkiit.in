"use client";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, DashField, DashSelect } from "@/components/dash";
import styles from "./events.module.css";

/** `day` counts from 1, the day the event starts. That way the stops follow when the event moves to another date. */
export type Stop = { day: number; time: string; title: string; note: string };

/** What happens when. Each stop's fields keep their own key, and `stops` sends the keys in the order shown. */
export function RunningOrder({ stops, days }: { stops: Stop[]; days: number }) {
  const [order, setOrder] = useState(() => stops.map((_, key) => key));
  const [said, setSaid] = useState("");
  const next = useRef(stops.length);
  /** What to focus once the list has changed, or a keyboard user ends up back at the top of the page. */
  const [focus, setFocus] = useState("");
  useEffect(() => {
    if (focus) document.querySelector<HTMLElement>(focus)?.focus();
  }, [focus, order]);

  const add = () => {
    const key = next.current++;
    setOrder([...order, key]);
    setFocus(`[name="stop-${key}-time"]`);
    setSaid(`Stop ${order.length + 1} added.`);
  };
  const move = (from: number, by: 1 | -1) => {
    const to = from + by;
    if (to < 0 || to >= order.length) return;
    const changed = [...order];
    [changed[from], changed[to]] = [changed[to], changed[from]];
    setOrder(changed);
    // At either end this button has nothing left to do, but it keeps the focus.
    setFocus(`[data-move="${order[from]}${by < 0 ? "up" : "down"}"]`);
    setSaid(`Moved to place ${to + 1} of ${order.length}.`);
  };
  const remove = (at: number) => {
    const left = order.filter((_, i) => i !== at);
    setOrder(left);
    setFocus(left.length ? `[name="stop-${left[Math.min(at, left.length - 1)]}-time"]` : "[data-add-stop]");
    setSaid(`Stop removed. ${left.length} left.`);
  };

  return (
    <fieldset className={styles.order}>
      <legend>Running order <span>(optional)</span></legend>
      {!order.length && <p className={styles.quiet}>What happens when. Leave it out if there&apos;s only one thing going on.</p>}
      <input type="hidden" name="stops" value={order.join(",")} />
      <ol>
        {order.map((key, i) => {
          const stop = stops[key] as Stop | undefined;
          const name = `stop-${key}`;
          return (
            <li key={key} aria-label={`Stop ${i + 1}`}>
              <div className={styles.stop} data-days={days > 1 || undefined}>
                {days > 1 && <DashSelect label="Day" name={`${name}-day`} defaultValue={String(stop?.day ?? 1)} pick="Day" options={Array.from({ length: days }, (_, d) => ({ value: String(d + 1), label: `Day ${d + 1}` }))} />}
                <DashField label="Time" name={`${name}-time`} type="time" defaultValue={stop?.time ?? ""} />
                <DashField label="What happens" name={`${name}-title`} maxLength={100} defaultValue={stop?.title ?? ""} autoComplete="off" />
                <DashField label="A few words about it" name={`${name}-note`} maxLength={240} defaultValue={stop?.note ?? ""} autoComplete="off" />
              </div>
              <div className={styles.stopEnd}>
                <Button look="clear" small data-move={`${key}up`} aria-disabled={i === 0 || undefined} aria-label={`Move stop ${i + 1} up`} onClick={() => move(i, -1)}><ArrowUp size={18} aria-hidden="true" /></Button>
                <Button look="clear" small data-move={`${key}down`} aria-disabled={i === order.length - 1 || undefined} aria-label={`Move stop ${i + 1} down`} onClick={() => move(i, 1)}><ArrowDown size={18} aria-hidden="true" /></Button>
                <Button look="quiet" small bad onClick={() => remove(i)}>Remove<span className="sr-only"> stop {i + 1}</span></Button>
              </div>
            </li>
          );
        })}
      </ol>
      <p role="status" className="sr-only">{said}</p>
      {order.length < 40 && <div><Button look="clear" small data-add-stop onClick={add}>{order.length ? "Add another stop" : "Add a stop"}</Button></div>}
    </fieldset>
  );
}
