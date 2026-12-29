"use client";

import { useEffect, useRef } from "react";
import { isLite } from "@/lib/lite";
import { clamp } from "@/lib/motion-store";
import type { PageShape } from "../shapes";
import styles from "./film.module.css";

/** On a phone, the metal of a slot in motion: it pours itself out of the mark when it is first seen, then turns as the page moves past. */
export function PageFilm({ shape }: { shape: PageShape }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!isLite()) return;
    const host = ref.current!;
    let gone = false;
    let stop: (() => void) | undefined;
    // Computers never download any of this.
    Promise.all([import("./open"), import("../films")]).then(([{ openFilm }, { pageFilms, POURED, TURNED }]) => {
      if (gone) return;
      const film = openFilm(host, { parts: [pageFilms[shape]], per: POURED + TURNED, width: 460, height: Math.round(460 * (pageFilms[shape].tall ?? 1)), speed: { pace: 14, chase: 6, pour: POURED } });
      if (!film) return;
      // Nothing pours behind the opening animation.
      let top = 0, run = 1, sent = -1, ready = document.documentElement.dataset.loaded !== undefined;
      const start = () => { ready = true; turn(); };
      const turn = () => {
        if (!ready) return;
        const to = POURED + Math.round(clamp((scrollY + innerHeight - top) / run) * TURNED * 8) / 8;
        if (to !== sent) film.go((sent = to));
      };
      const eye = new IntersectionObserver(([e]) => {
        host.toggleAttribute("data-away", !e.isIntersecting);
        if (!e.isIntersecting) return removeEventListener("scroll", turn);
        top = e.boundingClientRect.top + scrollY;
        run = innerHeight + e.boundingClientRect.height;
        addEventListener("scroll", turn, { passive: true });
        turn();
      });
      eye.observe(host);
      addEventListener("gfg:loaded", start, { once: true });
      const late = window.setTimeout(start, 3800);
      stop = () => { window.clearTimeout(late); removeEventListener("gfg:loaded", start); eye.disconnect(); removeEventListener("scroll", turn); film.close(); };
    });
    return () => { gone = true; stop?.(); };
  }, [shape]);

  return <span ref={ref} className={styles.film} />;
}
