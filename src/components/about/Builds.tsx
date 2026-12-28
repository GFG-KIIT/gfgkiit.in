import { domains } from "@/lib/content";
import styles from "./builds.module.css";

/** One first project per domain in one plain list. The picked one fills with ink and the glass beside it says whose it is. Radios and CSS, so it works before any script does. */
export function Builds() {
  return (
    <section id="builds" className={`on-paper ${styles.builds}`}>
      <div className="wrap">
        <h2 className="t-title">Pick what you&apos;d like to have made</h2>
        <p className={`t-lead ${styles.under}`}>One first project from each domain. The glass tells you where it lives.</p>
        <ul className={styles.list}>
          {domains.map((d, i) => (
            <li key={d.slug}>
              <label className={styles.row}>
                <input type="radio" name="build" defaultChecked={i === 0} />
                <span>{d.firstBuild}</span>
                <span className="sr-only">, {d.name}</span>
              </label>
              <div className={styles.answer}>
                <div>
                  <h3>{d.name}</h3>
                  <p>{d.line}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
