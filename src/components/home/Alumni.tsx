import Image from "next/image";
import type { CSSProperties } from "react";
import { initials, type Company } from "@/lib/content";
import { getAlumni, getCompanies } from "@/lib/content-db";
import { SampleNote } from "@/components/site/SampleNote";
import { AlumniReel } from "./AlumniReel";
import styles from "./alumni.module.css";

/** Lettering that would run off its arc is cut smaller, never cut off. */
const fit = (text: string) => (text.length > 30 ? { fontSize: `${Math.round(6300 / text.length) / 10}px` } : undefined);

/** One drop, pulling in two and closing again: a full cycle is four gaps. */
const drops = [
  { w: 60, d: "M4 30a26 26 0 1 1 52 0a26 26 0 1 1-52 0Z" },
  { w: 96, d: "M21 9C34 9 38 21 48 21S62 9 75 9a21 21 0 0 1 0 42C62 51 58 39 48 39S34 51 21 51a21 21 0 0 1 0-42Z" },
  { w: 112, d: "M1 30a20 20 0 1 1 40 0a20 20 0 1 1-40 0ZM71 30a20 20 0 1 1 40 0a20 20 0 1 1-40 0Z" },
];
const cycle = [0, 1, 2, 1];

function Logos({ companies, copy }: { companies: Company[]; copy?: boolean }) {
  return (
    <ul role="list" className={styles.set} aria-hidden={copy || undefined} data-copy={copy ? "" : undefined}>
      {companies.map(({ name, logo, scale }, i) => {
        const drop = drops[cycle[i % cycle.length]];
        return (
          <li key={name}>
            {/* eslint-disable-next-line @next/next/no-img-element -- an SVG at its own proportions gains nothing from the optimizer */}
            <img src={logo} alt={copy ? "" : name} style={{ "--scale": scale } as CSSProperties} />
            <svg viewBox={`0 0 ${drop.w} 60`} aria-hidden="true"><path d={drop.d} /></svg>
          </li>
        );
      })}
    </ul>
  );
}

export async function Alumni() {
  const [{ list, sample }, companies] = await Promise.all([getAlumni(), getCompanies()]);
  return (
    <section id="alumni" className={`on-ink ${styles.alumni}`} aria-labelledby="alumni-title">
      {/* The two arcs every medal's lettering runs along. */}
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <path id="medal-top" d="M47 200a153 153 0 0 1 306 0" />
          <path id="medal-foot" d="M31 200a169 169 0 0 0 338 0" />
        </defs>
      </svg>

      <AlumniReel
        head={
          <div>
            <h2 id="alumni-title" className="t-title">They graduated. It went fine.</h2>
            <p className="t-lead">What some of our seniors did next. Roll the medals along.</p>
            {sample && <SampleNote>Sample people and achievements, until the real ones are in.</SampleNote>}
          </div>
        }
      >
        <ol role="list" className={styles.list}>
          {list.map((a, i) => (
            <li key={i} data-long={a.achievement.length > 90 || undefined}>
              <h3>{a.achievement}</h3>
              <div className={styles.medal} aria-hidden="true">
                <div className={styles.turn} data-turn>
                  <svg viewBox="0 0 400 400">
                    <text style={fit(a.name)}><textPath href="#medal-top" startOffset="50%">{a.name}</textPath></text>
                    <text><textPath href="#medal-foot" startOffset="50%">Class of {a.batch}</textPath></text>
                    <circle cx="39" cy="200" r="4" /><circle cx="361" cy="200" r="4" />
                  </svg>
                  <div className={styles.face}>
                    <span>{initials(a.name)}</span>
                    {a.avatar && <Image src={a.avatar} alt="" fill sizes="280px" draggable={false} />}
                  </div>
                </div>
              </div>
              <div className={styles.who}>
                <p className="t-item">{a.name}</p>
                <p>Class of {a.batch}</p>
              </div>
              <dl className={styles.path}>
                <div><dt>Here</dt><dd>{a.then}</dd></div>
                <div><dt>Now</dt><dd>{a.now}</dd></div>
              </dl>
            </li>
          ))}
          <li className={styles.blank}>
            <div className={styles.medal} aria-hidden="true"><div className={styles.turn} data-turn /></div>
            <div className={styles.who}>
              <p className="t-item">Not struck yet</p>
              <p>For whoever graduates next.</p>
            </div>
          </li>
        </ol>
      </AlumniReel>

      {companies.length > 0 && <div className={styles.band}>
        <h3 className="t-item wrap">Where people from the chapter work</h3>
        <div className={styles.lamp}>
          <div className={styles.track} data-names="">
            <Logos companies={companies} />
            <Logos companies={companies} copy />
          </div>
        </div>
      </div>}
    </section>
  );
}
