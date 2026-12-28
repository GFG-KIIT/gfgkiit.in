import Link from "next/link";
import { Puddle } from "@/components/memories/Puddle";
import { ButtonLink } from "@/components/site/ui";
import type { Album } from "@/lib/content";
import styles from "./memories-teaser.module.css";

/** One spill: the newest album in a big pool and three drops trailing off it, joined by necks of metal. */
export function MemoriesTeaser({ albums }: { albums: Album[] }) {
  const four = albums.filter((a) => a.photos.length).slice(0, 4);
  if (!four.length) return null;
  return (
    <section id="memories" className={`on-paper ${styles.section}`} aria-labelledby="memories-title">
      <div className="wrap">
        <div className={styles.head}>
          <h2 id="memories-title" className="t-title">None of this was on the syllabus</h2>
          <ButtonLink href="/memories" look="clear">Open the album</ButtonLink>
        </div>
        <ul className={styles.spill}>
          {four.map((a, i) => (
            <li key={a.slug} data-pool>
              {i > 0 && <Neck id={`neck-${i}`} />}
              <Puddle photo={a.photos[0]} seed={a.slug} wide={i === 0} sizes={`(max-width: 760px) ${i ? 60 : 92}vw, ${[52, 36, 24, 16][i]}vw`} />
              <Link href={`/memories/${a.slug}`}>
                <h3>{a.title}</h3>
                {i === 0 && <p>{[a.date, `${a.photos.length} photos`].filter(Boolean).join(", ")}</p>}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Metal pulled thin between two pools. */
function Neck({ id }: { id: string }) {
  return (
    <svg className={styles.neck} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <linearGradient id={id} x2="0" y2="1">
        <stop offset="0.05" stopColor="#8a958f" /><stop offset="0.3" stopColor="#fafcfb" /><stop offset="0.48" stopColor="#c3ccc7" />
        <stop offset="0.56" stopColor="#26302b" /><stop offset="0.7" stopColor="#6f7a74" /><stop offset="0.86" stopColor="#eef2f0" /><stop offset="1" stopColor="#3c4741" />
      </linearGradient>
      <path d="M0 0C12 26 32 34 52 34S90 28 100 8V92C90 72 72 66 52 66S12 74 0 100Z" fill={`url(#${id})`} />
    </svg>
  );
}
