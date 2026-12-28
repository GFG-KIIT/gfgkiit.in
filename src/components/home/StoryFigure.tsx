"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { clamp, lerp } from "@/lib/motion-store";
import styles from "./story.module.css";

/** x, y, radius in a 600 by 600 box. */
type Drop = [number, number, number];
const COUNT = 88;
const CROWD = 58;
const drops = (at: (i: number) => Drop) => Array.from({ length: COUNT }, (_, i) => at(i).map((v) => Math.round(v * 10) / 10) as Drop);
const TAU = Math.PI * 2;

/** Golden angle: any number of drops, evenly spread over a disc. */
const spread = (k: number, count: number, reach: number): [number, number] => {
  const d = reach * Math.sqrt((k + 0.5) / count);
  return [300 + Math.cos(k * 2.39996) * d, 300 + Math.sin(k * 2.39996) * d];
};
/** Points along a hook and a stem: a question mark. */
const question = (u: number): [number, number] => {
  if (u > 0.78) return [300, 330 + ((u - 0.78) / 0.22) * 74];
  const a = Math.PI * (1.04 + (u / 0.78) * 1.44);
  return [300 + Math.cos(a) * 122, 208 + Math.sin(a) * 122];
};
/** Round the edge of a speech bubble, then down into its tail. */
const bubble = (u: number): [number, number] => {
  const a = u * TAU;
  const box = (Math.abs(Math.cos(a)) ** 3.4 + Math.abs(Math.sin(a)) ** 3.4) ** (-1 / 3.4);
  return [300 + Math.cos(a) * box * 226, 262 + Math.sin(a) * box * 164];
};

/** What the same drops did each year. Drop 0 is the green one. A year without a figure rests as one pool. */
const figures: Record<string, Drop[]> = {
  // the first twenty
  "2020": drops((i) => [...spread(i % 20, 20, 218), i < 20 ? 27 + ((i * 7) % 5) * 2.4 : 8]),
  // a crowd, each on their own spot
  "2021": drops((i) => [...spread(((i % CROWD) * 5 + 13) % CROWD, CROWD, 262), 18 + ((((i % CROWD) * 5 + 13) * 7) % 5) * 1.5]),
  // ask me anything
  "2022": drops((i) => (i === 0 ? [300, 494, 36] : [...question((i - 1) / (COUNT - 2)), 27])),
  // a chatbot, thinking: the green one is the first of its three dots
  "2023": drops((i) => {
    if (i < 3) return [204 + i * 96, 262, 30];
    const tail = i - (COUNT - 6);
    if (tail >= 0) return [186 - tail * 9, 440 + tail * 13, 25 - tail * 2.6];
    return [...bubble((i - 3) / (COUNT - 9)), 22];
  }),
  // three links of a chain
  "2024": drops((i) => {
    if (i === 0) return [300, 300, 26];
    const [link, k] = [(i - 1) % 3, Math.floor((i - 1) / 3)];
    const a = (k / 29) * TAU;
    return [126 + link * 174 + Math.cos(a) * 95, 416 - link * 116 + Math.sin(a) * 95, 19];
  }),
  // one thing everybody uses
  Now: drops((i) => {
    if (i === 0) return [448, 210, 48];
    if (i === 1) return [300, 306, 178];
    const a = (i / (COUNT - 2)) * TAU;
    return [300 + Math.cos(a) * (142 + Math.sin(a * 3) * 16), 306 + Math.sin(a) * (120 + Math.cos(a * 2) * 14), 68];
  }),
};
const figure = (year: string) => figures[year] ?? figures.Now;
const pour = gsap.parseEase("power3.inOut");

export function StoryFigure({ years }: { years: string[] }) {
  const ref = useRef<SVGSVGElement>(null);

  useGSAP(() => {
    gsap.registerPlugin(ScrollTrigger);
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
    let steps: ScrollTrigger[] = [];
    const follow = () => {
      const p = steps.reduce((sum, s) => sum + s.progress, 0);
      if (reduced) { now.p = Math.round(p); draw(); }
      else gsap.to(now, { p, duration: 0.45, ease: "power2.out", overwrite: true, onUpdate: draw });
    };
    // On a phone the figure sits above the words, so it has to finish before they reach its lower edge.
    const at = (wide: number, tall: number) => () => `top ${window.innerWidth > 860 ? wide : tall}%`;
    steps = items.slice(1).map((li) =>
      ScrollTrigger.create({ trigger: li, start: at(88, 98), end: at(48, 66), onUpdate: follow, onRefresh: follow }));
    draw();
    follow();
  }, { scope: ref });

  return (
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
  );
}
