import Link from "next/link";
import { site } from "@/lib/content";
import { getAlumni, getPeople, siteIsLive } from "@/lib/content-db";
import { wired } from "@/lib/env";
import styles from "./footer.module.css";
import { Pool } from "./Pool";

/** What a visitor should know while the site is being built. Every word depends on what's true right now. */
async function notReady() {
  if (siteIsLive()) return null;
  const shown = await Promise.all([getPeople(), getAlumni()]).catch(() => null);
  // The footer stands outside every page's own error message, so if it failed it would take the whole site with it.
  if (!shown) return "Still being built: some of the people shown may be samples. Don't count on anything you send or save here being kept.";
  const [people, medals] = shown.map((s) => s.sample);
  const samples = [people && "the people on the passes", people && "the members wall", medals && "the medals"].filter((x) => x !== false);
  const last = samples.pop();
  return [
    last && `Still being built: ${samples.length ? `${samples.join(", ")} and ${last}` : last} are samples.`,
    wired.database() ? "This is a test copy, so don't count on anything you send or save here being kept." : "Events, photos and numbers are real. Nothing you type into the forms is saved yet.",
  ].filter(Boolean).join(" ");
}

export async function Footer() {
  const note = await notReady();
  return (
    <footer id="footer" className={styles.footer}>
      <div className={`wrap ${styles.wrap}`}>
        <Pool className={styles.mark} />
        <div className={`on-ink ${styles.deep}`}>
          <nav aria-label="All pages" className={styles.pages}>
            <ul>
              {site.nav.map(({ label, href }) => <li key={href}><Link href={href} className="t-item">{label}</Link></li>)}
            </ul>
          </nav>
          <div className={styles.reach}>
            <a className={`t-item ${styles.mail}`} href={`mailto:${site.email}`}>{site.email}</a>
            <ul>
              {site.socials.map(({ label, href }) => <li key={href}><a href={href} target="_blank" rel="noopener">{label}</a></li>)}
            </ul>
          </div>
          <div className={styles.name}>
            <p className="t-lead">{site.about}</p>
            <p>{site.longName}, {site.place}</p>
            <p><Link href="/privacy">Privacy</Link></p>
          </div>
          {note && <p className={`t-small ${styles.demo}`}>{note}</p>}
        </div>
      </div>
    </footer>
  );
}
