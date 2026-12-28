"use client";

import { useEffect, useRef } from "react";
import { isLite } from "@/lib/lite";
import { smooth } from "@/lib/motion-store";
import { isDark, onTheme } from "@/components/site/theme/theme";
import styles from "./hero.module.css";

/** A file from scripts/stills.mjs: how many frames, how long each one is, then the frames as WebP. Unpacked away from the main thread. */
async function unpack(dark: boolean) {
  const url = dark ? new URL("../metal/stills/hero-dark.film", import.meta.url) : new URL("../metal/stills/hero-light.film", import.meta.url);
  const file = await (await fetch(url)).arrayBuffer();
  const head = new DataView(file);
  const count = head.getUint32(0, true);
  let from = 4 + count * 4;
  return Promise.all(Array.from({ length: count }, (_, i) => {
    const size = head.getUint32(4 + i * 4, true);
    const picture = new Blob([new Uint8Array(file, from, size)], { type: "image/webp" });
    from += size;
    return createImageBitmap(picture);
  }));
}

/** The hero's trick for phones: the same turn from tangle to mark, photographed. Scrolling picks a frame, and copying one is all the work there is. */
export function HeroFilm() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isLite() || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = ref.current!, html = document.documentElement;
    const hero = canvas.closest<HTMLElement>("[data-metal-hero]")!;
    const c = canvas.getContext("2d")!;
    let film: ImageBitmap[] = [];
    let shown = -1, frame = 0, start = 0, run = 1, asked = 0;

    const draw = () => {
      frame = 0;
      const end = film.length - 1;
      if (end < 0) return;
      const turn = smooth(0.02, 0.62, (scrollY - start) / run);
      const k = Math.round(turn * end);
      if (k === shown) return;
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.drawImage(film[k], 0, 0, canvas.width, canvas.height);
      if ((k === end) !== (shown === end) || shown < 0) html.toggleAttribute("data-clicked", k === end);
      if (shown < 0) canvas.dataset.on = "";
      shown = k;
    };
    const ask = () => { frame ||= requestAnimationFrame(draw); };
    const load = async () => {
      const mine = ++asked;
      try {
        const next = await unpack(isDark());
        if (mine !== asked) return next.forEach((f) => f.close());
        film.forEach((f) => f.close());
        film = next;
        canvas.width = film[0].width;
        canvas.height = film[0].height;
        shown = -1;
        html.setAttribute("data-gl", "");
        ask();
      } catch { /* The first picture stays, and the words are all there. */ }
    };

    const size = new ResizeObserver(() => {
      start = hero.getBoundingClientRect().top + scrollY;
      run = Math.max(1, hero.offsetHeight - canvas.closest<HTMLElement>("[data-pin]")!.offsetHeight);
      ask();
    });
    size.observe(hero);
    // Only listens while the hero is on screen.
    const eye = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) addEventListener("scroll", ask, { passive: true });
      else removeEventListener("scroll", ask);
      ask();
    });
    eye.observe(hero);
    // After everything the page needs first.
    if (document.readyState === "complete") load();
    else addEventListener("load", load, { once: true });
    const off = onTheme(load);
    return () => {
      asked = -1;
      off();
      eye.disconnect();
      size.disconnect();
      cancelAnimationFrame(frame);
      removeEventListener("scroll", ask);
      removeEventListener("load", load);
      film.forEach((f) => f.close());
      film = [];
      delete canvas.dataset.on;
      html.removeAttribute("data-gl");
      html.removeAttribute("data-clicked");
    };
  }, []);

  return <span className={styles.film}><canvas ref={ref} /></span>;
}
