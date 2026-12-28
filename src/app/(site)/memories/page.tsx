import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { MetalFirst } from "@/components/metal/MetalFirst";
import { Print } from "@/components/memories/Print";
import album from "@/components/memories/album.module.css";
import { getAlbums } from "@/lib/content-db";
import styles from "./memories.module.css";

export const metadata: Metadata = {
  title: "Memories",
  description: "The GFG KIIT photo album: one for every event we've held.",
};

async function shelf() {
  "use cache";
  cacheLife("hours");
  return getAlbums(Date.now());
}

export default async function MemoriesPage() {
  const albums = await shelf();
  const full = albums.filter((a) => a.photos.length);
  const empty = albums.filter((a) => !a.photos.length);
  return (
    <main id="main">
      <header className={`studio wrap ${styles.head}`}>
        <div>
          <h1 className="t-hero">The chapter album</h1>
        </div>
        <MetalFirst shape="frames" className={styles.metal} />
      </header>
      <div className={`on-paper ${styles.floor}`}>
        <div className="wrap">
          {!albums.length && <p className="t-lead">Nothing in here yet. The first album goes up after our next event.</p>}
          <div className={album.shelf}>
            {full.map((a, i) => (
              <section key={a.slug} className={album.spread} aria-labelledby={a.slug}>
                <div className={album.about}>
                  <h2 id={a.slug} className="t-title"><Link href={`/memories/${a.slug}`}>{a.title}</Link></h2>
                  {a.date && <p className={album.date}>{[a.date, a.place].filter(Boolean).join(", ")}</p>}
                  <p className="t-lead">{a.text[0]}</p>
                  <p className={album.open} aria-hidden="true">{a.photos.length === 1 ? "Open the photo" : `Open all ${a.photos.length} photos`}</p>
                </div>
                <div className={album.pile} data-few={a.photos.length < 4 || undefined}>
                  {a.photos.slice(0, a.photos.length < 4 ? 2 : 4).map((p, n) => (
                    <Print key={p.src} photo={p} sizes={`(max-width: 760px) ${n ? 45 : 76}vw, ${n ? 25 : 40}vw`} eager={i === 0 && n === 0} />
                  ))}
                </div>
              </section>
            ))}
          </div>
          {empty.length > 0 && (
            <section className={album.waiting} aria-labelledby="waiting">
              <h2 id="waiting" className="t-title">Pages still waiting for photos</h2>
              <p className="t-lead">Were you there? Send us what&apos;s on your phone.</p>
              <ul>
                {empty.map((a) => (
                  <li key={a.slug}>
                    <h3 className="t-item"><Link href={`/memories/${a.slug}`}>{a.title}</Link></h3>
                    <p>{a.text[0]}</p>
                    <p>{a.date}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
