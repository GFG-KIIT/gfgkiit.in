"use client";

import { useEffect, useRef, useState } from "react";
import { isLite, onDesktop } from "@/lib/lite";
import { clamp, lerp } from "@/lib/motion-store";
import { watchPassed } from "@/lib/passed";
import { COUNT, figures } from "./story-figures";
import styles from "./story.module.css";
import y2020 from "@/components/metal/stills/story-2020.webp";
import y2021 from "@/components/metal/stills/story-2021.webp";
import y2022 from "@/components/metal/stills/story-2022.webp";
import y2023 from "@/components/metal/stills/story-2023.webp";
import y2024 from "@/components/metal/stills/story-2024.webp";
import y2025 from "@/components/metal/stills/story-2025.webp";
import y2026 from "@/components/metal/stills/story-2026.webp";
import now from "@/components/metal/stills/story-now.webp";

/** What a phone shows: the same figures, photographed by scripts/stills.mjs. The live one runs eight filters over half the screen. */
const photos: Record<string, typeof now> = { "2020": y2020, "2021": y2021, "2022": y2022, "2023": y2023, "2024": y2024, "2025": y2025, "2026": y2026 };

/** The years scripts/stills.mjs filmed. */
const FILMED = "2020,2021,2022,2023,2024,2025,2026,Now";
const figure = (year: string) => figures[year] ?? figures.Now;
/** power3.inOut */
const pour = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);

export function StoryFigure({ years }: { years: string[] }) {
  const ref = useRef<SVGSVGElement>(null);
  const reel = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const key = years.join();

  useEffect(() => {
    if (!isLite()) return;
    const items = [...ref.current!.closest("[data-history]")!.querySelectorAll("li")];
    let gone = false;
    let film: { go: (to: number) => void; close: () => void } | null = null;
    let year = 0, per = 0;
    // The drops run from one year's figure to the next. Until the film is here, or if the years have changed since it was made, one photograph fades into another.
    const show = () => { if (film) film.go(year * per); else setAt(year); };
    if (key === FILMED) Promise.all([import("@/components/metal/film/open"), import("@/components/metal/films")]).then(([{ openFilm }, { storyFilms, PER }]) => {
      if (gone) return;
      per = PER;
      film = openFilm(reel.current!, { parts: storyFilms, per, width: 700, height: 758, speed: { pace: 9, chase: 1.5 } });
      show();
    });
    const stop = watchPassed(items, 0.8, (n) => { year = Math.max(0, n - 1); show(); });
    return () => { gone = true; stop(); film?.close(); };
  }, [key]);

  useEffect(() => onDesktop(({ gsap, ScrollTrigger }) => {
    const years = key.split(",");
    const circles = [...ref.current!.querySelectorAll("circle")].reverse();
    const items = [...ref.current!.closest("[data-history]")!.querySelectorAll("li")];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = { p: 0 };
    const draw = () => {
      const from = Math.min(Math.floor(now.p), years.length - 1);
      const a = figure(years[from]);
      const b = figure(years[Math.min(from + 1, years.length - 1)]);
      circles.forEach((c, i) => {
        const e = pour(clamp((now.p - from) * 1.45 - ((i * 13) % COUNT / COUNT) * 0.45));
        c.setAttribute("cx", lerp(a[i][0], b[i][0], e).toFixed(1));
        c.setAttribute("cy", lerp(a[i][1], b[i][1], e).toFixed(1));
        c.setAttribute("r", lerp(a[i][2], b[i][2], e).toFixed(1));
      });
    };
    let steps: { progress: number }[] = [];
    const follow = () => {
      const p = steps.reduce((sum, s) => sum + s.progress, 0);
      if (reduced) { now.p = Math.round(p); draw(); }
      else gsap.to(now, { p, duration: 0.45, ease: "power2.out", overwrite: true, onUpdate: draw });
    };
    // In a narrow window the figure sits above the words, so it has to finish before they reach its lower edge.
    const at = (wide: number, tall: number) => () => `top ${window.innerWidth > 860 ? wide : tall}%`;
    steps = items.slice(1).map((li) =>
      ScrollTrigger.create({ trigger: li, start: at(88, 98), end: at(48, 66), onUpdate: follow, onRefresh: follow }));
    draw();
    follow();
  }), [key]);

  return (
    <>
    <div ref={reel} className={styles.photos} aria-hidden="true">
      {years.map((year, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- already the right size, and never fetched on a computer
        <img key={year} src={(photos[year] ?? now).src} width={810} height={878} alt="" loading="lazy" decoding="async" data-on={i === at || undefined} />
      ))}
    </div>
    <svg ref={ref} className={styles.figure} viewBox="0 0 600 600" aria-hidden="true">
      <defs>
        {/* Reads the drops as a height map, finds the slope, and looks the slope up in a strip of studio reflections. */}
        <filter id="story-metal" filterUnits="userSpaceOnUse" x="0" y="10" width="600" height="640" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="soft" />
          <feColorMatrix in="soft" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 24 -11" result="body" />
          <feGaussianBlur in="body" stdDeviation="9" result="near" />
          <feGaussianBlur in="body" stdDeviation="40" result="far" />
          <feComposite in="near" in2="far" operator="arithmetic" k2="0.45" k3="0.55" result="height" />
          <feOffset in="height" dx="4" dy="12" result="h1" />
          <feOffset in="height" dx="-4" dy="-12" result="h2" />
          <feColorMatrix in="h1" values="0 0 0 -1 1  0 0 0 -1 1  0 0 0 -1 1  0 0 0 0 1" result="a" />
          <feColorMatrix in="h2" values="0 0 0 1 0  0 0 0 1 0  0 0 0 1 0  0 0 0 0 1" result="b" />
          <feComposite in="a" in2="b" operator="arithmetic" k2="1" k3="1" k4="-0.5" />
          {/* evens out the steps of an 8-bit height map */}
          <feGaussianBlur stdDeviation="2.4" result="slope" />
          <feComponentTransfer in="slope" result="chrome">
            <feFuncR type="table" tableValues="0.82 0.98 0.66 0.1 0.46 0.83 0.94 1 0.74 0.16 0.07" />
            <feFuncG type="table" tableValues="0.85 1 0.7 0.14 0.51 0.87 0.96 1 0.78 0.2 0.1" />
            <feFuncB type="table" tableValues="0.83 0.99 0.68 0.12 0.48 0.85 0.95 1 0.76 0.18 0.08" />
          </feComponentTransfer>
          <feComponentTransfer in="slope" result="glass">
            <feFuncR type="table" tableValues="0.9 0.6 0.16 0.02 0.01 0.05 0.12 0.4 0.2 0.04 0.02" />
            <feFuncG type="table" tableValues="0.98 0.85 0.5 0.2 0.14 0.42 0.56 0.8 0.6 0.3 0.18" />
            <feFuncB type="table" tableValues="0.93 0.7 0.28 0.1 0.07 0.2 0.28 0.52 0.34 0.14 0.09" />
          </feComponentTransfer>
          <feColorMatrix in="soft" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  3.2 0 0 0 -1.1" result="green" />
          <feComposite in="glass" in2="green" operator="in" result="tint" />
          <feMerge result="both"><feMergeNode in="chrome" /><feMergeNode in="tint" /></feMerge>
          <feComposite in="both" in2="body" operator="in" result="metal" />
          <feOffset in="near" dy="24" />
          <feColorMatrix values="0 0 0 0 0.05  0 0 0 0 0.09  0 0 0 0 0.07  0 0 0 0.26 0" result="shade" />
          <feMerge><feMergeNode in="shade" /><feMergeNode in="metal" /></feMerge>
        </filter>
      </defs>
      <g filter="url(#story-metal)">
        {/* Red means green to the filter. Drop 0 comes first in the list and is painted last, so nothing covers it. */}
        {figure(years[years.length - 1]).map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={i ? "#000" : "#f00"} />).reverse()}
      </g>
    </svg>
    </>
  );
}
