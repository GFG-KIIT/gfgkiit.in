"use client";

import { useState, type CSSProperties } from "react";
import type { Bit, Pace } from "@/lib/content";
import { Pour } from "./Pour";
import styles from "./about.module.css";

/** Same metal, more of it: the bead's area grows with the hours. */
const radius = (hours: number) => (hours ? 34 * Math.sqrt(hours) + 4 : 0);
const plural = (h: number) => `${h} ${h === 1 ? "hour" : "hours"}`;

export function Week({ bits, paces }: { bits: Bit[]; paces: Pace[] }) {
  const [pace, setPace] = useState(1);
  const total = (p: number) => bits.reduce((sum, b) => sum + (b.from <= p ? b.hours : 0), 0);
  const hours = total(pace);
  const radii = bits.map((b) => (b.from <= pace ? radius(b.hours) : 0));

  return (
    <section id="week" className={`on-paper ${styles.week}`}>
      <div className={`wrap ${styles.weekHead}`}>
        <div className={styles.weekWords}>
          <h2 className="t-title">It takes as much of your week as you let it.</h2>
          <p className="t-lead">There’s no timetable to keep. Pick how much you can give, and see where it could go.</p>
        </div>
        <fieldset className={styles.paces}>
          <legend>How much time have you got?</legend>
          {paces.map((p, i) => (
            <label key={p.name}>
              <input type="radio" name="pace" checked={i === pace} onChange={() => setPace(i)} />
              <span className={styles.drop} style={{ "--d": `${16 + Math.sqrt(total(i)) * 13}px` } as CSSProperties} aria-hidden="true" />
              <span><b>{plural(total(i))}</b> {p.name}</span>
            </label>
          ))}
        </fieldset>
      </div>

      <div className={styles.stream}>
        <Pour radii={radii} />
        <ol className={`wrap ${styles.days}`}>
          {bits.map((b, i) => (
            <li key={b.title} data-off={radii[i] ? undefined : ""}>
              <h3 className={styles.day}>{b.title}</h3>
              <span className={styles.bead} data-bead style={{ "--r": `${radii[i]}px` } as CSSProperties} aria-hidden="true" />
              <div className={styles.plan}>
                <p className="t-item">{plural(b.hours)}</p>
                <p className="t-small">{b.note}</p>
                {b.from > pace && <p className={styles.skip}>Not at this pace</p>}
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className={`wrap ${styles.sum}`} aria-live="polite">
        <p className={styles.total}><span className="t-metal">{hours}</span> hours</p>
        <p className="t-lead">That&apos;s {Math.round((hours / 168) * 100)}% of a week. {paces[pace].get}</p>
      </div>
    </section>
  );
}
