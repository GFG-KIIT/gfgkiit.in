"use client";

import { useEffect, useRef } from "react";
import { isLite } from "@/lib/lite";
import { smooth } from "@/lib/motion-store";
import styles from "./hero.module.css";

/** How many pictures scripts/stills.mjs takes of the turn, less the first. */
const LAST = 25;

/** The hero's trick for phones: the same turn from tangle to mark, filmed. Scrolling says how far it has turned, and the film follows. */
export function HeroFilm() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!isLite()) return;
    const host = ref.current!, html = document.documentElement;
    const hero = host.closest<HTMLElement>("[data-metal-hero]")!;
    let gone = false;
    let stop: (() => void) | undefined;
    Promise.all([import("@/components/metal/film/open"), import("@/components/metal/films")]).then(([{ openFilm }, { heroFilm }]) => {
      if (gone) return;
      const film = openFilm(host, { parts: [heroFilm], per: LAST, width: 760, height: Math.round((760 * 1.4 * 306) / (1.08 * 602)), speed: { pace: 6, chase: 16 } });
      if (!film) return;
      let start = 0, run = 1, sent = -1;
      const turn = () => {
        const to = Math.round(smooth(0.02, 0.62, (scrollY - start) / run) * LAST * 16) / 16;
        if (to === sent) return;
        if ((to === LAST) !== (sent === LAST) || sent < 0) html.toggleAttribute("data-clicked", to === LAST);
        film.go((sent = to));
      };
      html.setAttribute("data-gl", "");
      const size = new ResizeObserver(() => {
        start = hero.getBoundingClientRect().top + scrollY;
        run = Math.max(1, hero.offsetHeight - host.closest<HTMLElement>("[data-pin]")!.offsetHeight);
        turn();
      });
      size.observe(hero);
      // Only listens while the hero is on screen.
      const eye = new IntersectionObserver(([e]) => {
        host.toggleAttribute("data-away", !e.isIntersecting);
        if (e.isIntersecting) addEventListener("scroll", turn, { passive: true }); else removeEventListener("scroll", turn);
        turn();
      });
      eye.observe(hero);
      stop = () => {
        size.disconnect(); eye.disconnect(); removeEventListener("scroll", turn); film.close();
        html.removeAttribute("data-gl"); html.removeAttribute("data-clicked");
      };
    });
    return () => { gone = true; stop?.(); };
  }, []);

  return <span ref={ref} className={styles.film} />;
}
