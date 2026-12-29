"use client";

import type { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MetalSlot } from "@/components/metal/MetalSlot";
import type { Domain } from "@/lib/content";
import { isLite, onDesktop } from "@/lib/lite";
import { watchPassed } from "@/lib/passed";
import styles from "./domains.module.css";

/**
 * A wheel of names: the metal takes the shape of whichever one is in the middle. On a phone the metal is a film, and the wheel turns by moving finished
 * pictures of the names, never by laying them out again. Where the film can't play it is a list, each name beside its own shape (`pictures`).
 */
export function DomainPicker({ domains, pictures }: { domains: Domain[]; pictures: ReactNode[] }) {
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const trigger = useRef<ScrollTrigger | null>(null);
  const reel = useRef<HTMLDivElement>(null);
  const marks = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [live, setLive] = useState(false);
  const last = domains.length - 1;

  useEffect(() => {
    const section = root.current!;
    const undo = onDesktop(({ gsap, ScrollTrigger }) => {
      const items = [...list.current!.children] as HTMLElement[];
      const move = gsap.quickTo(list.current, "y", { duration: 0.6, ease: "power3.out" });
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const place = (i: number) => {
        const y = -(items[i].offsetTop + items[i].offsetHeight / 2);
        if (still) gsap.set(list.current, { y });
        else move(y);
      };
      trigger.current = ScrollTrigger.create({
        trigger: root.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          const i = Math.min(last, Math.floor(self.progress * (last + 0.999)));
          setAt(i);
          place(i);
        },
        onRefresh: (self) => place(Math.min(last, Math.floor(self.progress * (last + 0.999)))),
      });
      section.dataset.live = "";
      setLive(true);
      place(0);
      return () => { trigger.current = null; delete section.dataset.live; };
    });
    return undo;
  }, [last]);

  useEffect(() => {
    if (document.documentElement.dataset.film === undefined) return;
    const section = root.current!, names = list.current!, items = [...names.children] as HTMLElement[];
    let gone = false;
    let stop: (() => void) | undefined;
    Promise.all([import("@/components/metal/film/open"), import("@/components/metal/films")]).then(([{ openFilm }, { wheelFilms, PER }]) => {
      if (gone) return;
      const film = openFilm(reel.current!, { parts: wheelFilms, per: PER, width: 500, height: 500, speed: { pace: 11, chase: 1.4 } });
      let at = 0, middles: number[] = [];
      const place = () => {
        names.style.transform = `translateY(${-middles[at]}px)`;
        items.forEach((li, i) => {
          li.dataset.away = String(Math.min(4, Math.abs(i - at)));
          li.toggleAttribute("data-below", i > at);
        });
      };
      const measure = () => {
        middles = items.map((li) => li.offsetTop + li.offsetHeight / 2);
        section.style.setProperty("--room", `${Math.max(...items.map((li) => (li.lastElementChild as HTMLElement).offsetHeight))}px`);
        place();
      };
      const size = new ResizeObserver(measure);
      size.observe(names);
      const watch = watchPassed([...marks.current!.children], 0.5, (n) => { at = Math.max(0, n - 1); film?.go(at * PER); if (middles.length) place(); });
      setLive(true);
      stop = () => { size.disconnect(); watch(); film?.close(); names.style.transform = ""; };
    });
    return () => { gone = true; stop?.(); };
  }, [last]);

  const choose = (i: number) => {
    const mark = marks.current!.children[i];
    if (isLite()) return window.scrollTo({ top: scrollY + mark.getBoundingClientRect().top - innerHeight * 0.4, behavior: "smooth" });
    const t = trigger.current;
    if (t) window.scrollTo({ top: t.start + ((i + 0.5) / (last + 1)) * (t.end - t.start), behavior: "smooth" });
  };

  return (
    <section ref={root} className={styles.domains} id="domains" aria-labelledby="domains-title">
      <div ref={marks} className={styles.marks} aria-hidden="true">{domains.map((d) => <i key={d.slug} />)}</div>
      <div className={styles.pin}>
        <header className={styles.title}>
          <h2 id="domains-title" className="t-title">
            Pick your shape
          </h2>
          <p>{domains.length} domains. Start with one, change your mind later.</p>
        </header>
        <MetalSlot shape={domains[at].slug} className={styles.metal} />
        <div ref={reel} className={styles.reel} aria-hidden="true">{pictures[0]}</div>
        <div className={styles.window}>
          <ul ref={list}>
            {domains.map((d, i) => (
              <li key={d.slug} data-away={Math.min(4, i)} data-below={i > 0 || undefined} data-on={i === at || undefined} style={{ "--away": Math.min(4, Math.abs(i - at)) } as React.CSSProperties}>
                <h3>
                  {live ? <button type="button" onClick={() => choose(i)} onFocus={(e) => e.currentTarget.matches(":focus-visible") && choose(i)} aria-current={i === at || undefined}>
                    {d.name}
                  </button> : d.name}
                </h3>
                {pictures[i]}
                <div className={styles.more}>
                  <div>
                    <p>{d.line}</p>
                    <p>First month: {d.firstBuild.charAt(0).toLowerCase() + d.firstBuild.slice(1)}.</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
