import type { CSSProperties } from "react";
import styles from "./contact.module.css";

/** From the underside of a bead to its top. */
const bands = "0.3 0.5 0.8 0.62 0.2 0.07 0.05 0.16 0.42 1 1 0.72 0.5 0.36 0.24";

/**
 * What is typed, as metal: one bead per word, as long as the word is, running together where they touch.
 * It scales so a full-length message still fits the box.
 */
export function Melt({ text, poured }: { text: string; poured: boolean }) {
  const lengths = text.trim().split(/\s+/).filter(Boolean).map((w) => Math.min(w.length, 24));
  // How much metal there is decides how thick a line can be. 520 x 230 is the box at its usual size.
  const load = lengths.reduce((sum, n) => sum + n * 0.5 + 0.7, 0) * 1.44;
  const size = Math.min(34, Math.max(6, Math.sqrt((520 * 230 * 0.85) / Math.max(load, 1))));
  return (
    <div className={styles.melt} aria-hidden="true" data-poured={poured ? "" : undefined} style={{ "--s": `${size}px` } as CSSProperties}>
      <svg width="0" height="0" className={styles.filter}>
        <filter id="message-melt" x="-5%" y="-10%" width="110%" height="120%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={size * 0.13} />
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8" />
          {/* The beads are a plain light-to-dark ramp. This turns the ramp into the bands you see in polished metal. */}
          <feComponentTransfer>
            <feFuncR type="table" tableValues={bands} />
            <feFuncG type="table" tableValues={bands} />
            <feFuncB type="table" tableValues={bands} />
          </feComponentTransfer>
        </filter>
      </svg>
      <div className={styles.beads}>
        {lengths.length ? lengths.map((n, i) => <i key={i} style={{ "--n": n } as CSSProperties} />) : <i className={styles.first} />}
      </div>
      <p>{lengths.length ? `Your message, in metal. ${lengths.length} ${lengths.length === 1 ? "word" : "words"} so far.` : "Start typing. Every word turns to metal."}</p>
    </div>
  );
}
