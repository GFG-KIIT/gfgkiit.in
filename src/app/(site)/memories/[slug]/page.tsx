import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { Print } from "@/components/memories/Print";
import { Viewer } from "@/components/memories/Viewer";
import styles from "@/components/memories/album.module.css";
import floor from "../memories.module.css";
import { ButtonLink } from "@/components/site/ui";
import ui from "@/components/site/ui.module.css";
import { getAlbums, getUpcomingEvents, untilNextIsOver } from "@/lib/content-db";
import { tags } from "@/lib/tags";

/** An album is drawn on its first visit and kept, with nothing worth showing before it. */
export const instant = false;

/**
 * One album and its neighbours, kept under its own address. A list shared by every album is stored with the build, and Next hands that old copy
 * to the first visitor after a change: a photo somebody asked us to hide came back that way, and a new album answered 404. check-flows looks at first visits.
 */
async function load(slug: string) {
  "use cache";
  cacheTag(tags.albums, tags.events);
  const now = Date.now(), albums = await getAlbums(now), at = albums.findIndex((a) => a.slug === slug);
  // Somebody may look before the event is over. That "not here" lasts no longer than the event does.
  const ahead = at < 0 ? (await getUpcomingEvents(now)).filter((e) => e.slug === slug) : [];
  if (ahead.length) cacheLife(untilNextIsOver(ahead, now));
  else cacheLife("hours");
  return at < 0 ? null : { album: albums[at], newer: albums[(at - 1 + albums.length) % albums.length], older: albums[(at + 1) % albums.length], count: albums.length };
}
/** The title and the page share one read. A title that fails takes the whole site's error page with it, so it stays quiet and leaves that to the page. */
const read = cache(load);
/**
 * No album is drawn at build time, on purpose. A page made then carries its data along, and Next trusts that over a change made since,
 * so a hidden photo was back for one visitor after every change. Drawn on its first visit instead, it stays as fast from then on.
 * Next refuses an empty list, so it gets one slug that isn't there.
 */
export const generateStaticParams = () => [{ slug: "none" }];

export async function generateMetadata({ params }: PageProps<"/memories/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const found = await read(slug).catch(() => "away" as const);
  if (found === "away") return { title: "Give it a minute" };
  const album = found?.album;
  return album ? { title: `${album.title} memories`, description: [album.text[0], album.date].filter(Boolean).join(" ") } : { title: "No such album" };
}

export default async function AlbumPage({ params }: PageProps<"/memories/[slug]">) {
  const { slug } = await params;
  const found = await read(slug);
  if (!found) notFound();
  const { album, newer, older, count } = found;
  const shots = album.photos.map((p, i) => ({ ...p, id: `photo-${i + 1}` }));

  return (
    <main id="main">
      <header className={`studio wrap ${styles.top}`}>
        <div>
          <h1 className="t-hero">{album.title}</h1>
          {album.date && <p className={styles.when}>{[album.date, album.place].filter(Boolean).join(", ")}</p>}
          <div className={styles.text}>
            {album.text.map((t, i) => <p key={i} className="t-lead">{t}</p>)}
            {album.link && <a className={`${ui.button} ${ui.solid}`} href={album.link.href} target="_blank" rel="noopener">{album.link.label}</a>}
          </div>
        </div>
        <MetalSlot shape="frames" className={styles.metal} />
      </header>
      <div className={`on-paper ${floor.floor}`}>
        <div className="wrap">
          {shots.length ? (
            <Viewer shots={shots} album={[album.title, album.date].filter(Boolean).join(", ")}>
              <ul className={styles.wall}>
                {shots.map((p, i) => (
                  <li key={p.id} id={p.id} data-tall={p.height > p.width || undefined}>
                    <Print photo={p} sizes="(max-width: 760px) 92vw, 56vw" eager={i < 2}>
                      <button type="button" data-photo={p.id} aria-haspopup="dialog">{p.caption ?? `Photo ${i + 1}`}</button>
                    </Print>
                  </li>
                ))}
              </ul>
            </Viewer>
          ) : (
            <section className={styles.blank} aria-labelledby="blank">
              <Print />
              <div>
                <h2 id="blank" className="t-title">No photos of this one yet</h2>
                <p className="t-lead">If you were there and took some, send them over and they&apos;ll go up here.</p>
                <ButtonLink href="/contact" look="clear">Write to us</ButtonLink>
              </div>
            </section>
          )}
          {shots.length > 0 && <p className={styles.down}><Link href={`/contact?about=photo&album=${album.slug}`}>Is this you, and you&apos;d rather not be here? Ask us to take it down</Link></p>}
          <nav className={styles.more} aria-label="More albums">
            {count > 2 && <Link href={`/memories/${newer.slug}`}><span>Page back</span><b className="t-item">{newer.title}</b></Link>}
            <Link href="/memories"><span>Everything</span><b className="t-item">The chapter album</b></Link>
            {count > 1 && <Link href={`/memories/${older.slug}`}><span>Next page</span><b className="t-item">{older.title}</b></Link>}
          </nav>
        </div>
      </div>
    </main>
  );
}
