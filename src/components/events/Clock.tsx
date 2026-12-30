"use client";

import { useEffect, useRef } from "react";
import { isLite, onDesktop } from "@/lib/lite";
import { watchPassed } from "@/lib/passed";
import { scrub } from "@/lib/scrub";
import s from "./clock.module.css";

const R = 236;
const at = (hour: number, r: number) => {
  const a = (hour / 12) * Math.PI * 2;
  return [300 + Math.sin(a) * r, 300 - Math.cos(a) * r].map((n) => Math.round(n * 100) / 100);
};

/** Months round the dial, January at the top. */
const names = ["Jan", "Apr", "Jul", "Oct"];
/** How much of the ring stays poured behind the hand. */
const TAIL = 3.4;
/** Where on a phone's screen a row meets its stop: just under the clock. */
const LINE = 0.66;

/**
 * A clock where one turn is a year. The long hand goes round the months, the short drop moves on one hour per year, as it would on a real clock.
 * Each part that turns is its own picture, so turning it repaints nothing. On a phone the browser itself ties the hands to the scroll, and only the year and the lit row are ours.
 * `months` are the stops, counted from January of `year`. Scrolling the list with id `list` runs the time.
 */
export function Clock({ months, year, list }: { months: number[]; year: number; list: string }) {
  const root = useRef<HTMLDivElement>(null);
  const hourAt = (m: number) => (year % 12) * 30 + m * 2.5;
  const key = months.join();

  useEffect(() => {
    const months = key.split(",").map(Number);
    const hourAt = (m: number) => (year % 12) * 30 + m * 2.5;
    const rows = [...document.querySelectorAll<HTMLElement>(`#${list} > li`)];
    if (rows.length < 2) return;
    const [years, month, pour] = ["years", "month", "pour"].map((n) => root.current!.querySelector<SVGElement>(`[data-${n}]`)!);
    const labels = [...root.current!.querySelectorAll("[data-label]")];
    const stops = [...root.current!.querySelectorAll("[data-stop]")];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let tied: (() => void)[] = [];
    /** Phones: the whole run of the hands, handed over once. Each stop is reached as its row comes up to the clock. */
    const tie = () => {
      const row = rows[0].parentElement!, V = innerHeight, run = V + row.offsetHeight;
      const when = rows.map((r) => (V * (1 - LINE) + r.offsetTop - row.offsetTop * (r.offsetParent === row ? 0 : 1) + r.offsetHeight / 2) / run);
      const frames = (turn: (m: number) => number): Keyframe[] => [0, ...when, 1].map((offset, n) => ({ offset: Math.min(1, Math.max(0, offset)), easing: "ease-in-out", transform: `rotate(${turn(months[Math.min(months.length - 1, Math.max(0, n - 1))])}deg)` }));
      const next = [scrub(years, frames(hourAt), { view: row }), scrub(month, frames((m) => m * 30), { view: row }), scrub(pour, frames((m) => (m - TAIL) * 30 - 90), { view: row })];
      tied.forEach((stop) => stop());
      tied = next.filter((x) => x !== null);
    };
    let size: ResizeObserver | undefined;
    let near: IntersectionObserver | undefined;
    if (isLite()) {
      size = new ResizeObserver(() => { if (tied.length) tie(); });
      size.observe(rows[0].parentElement!);
      // Only while the clock is about: a tied hand keeps a layer of its own, seen or not.
      near = new IntersectionObserver(([e]) => { if (e.isIntersecting) tie(); else { tied.forEach((stop) => stop()); tied = []; } }, { rootMargin: "25% 0px" });
      near.observe(rows[0].parentElement!);
    }
    const show = (progress: number) => {
      const place = progress * (rows.length - 1);
      const near = Math.round(place);
      const i = Math.min(Math.floor(place), rows.length - 2);
      // The hands rest a little at each stop and hurry between them.
      const f = place - i;
      const eased = f * f * (3 - 2 * f);
      const m = reduced ? months[near] : months[i] + (months[i + 1] - months[i]) * eased;
      years.style.transform = `rotate(${hourAt(m)}deg)`;
      month.style.transform = `rotate(${m * 30}deg)`;
      pour.style.transform = `rotate(${(m - TAIL) * 30 - 90}deg)`;
      const now = String(year + Math.floor(m / 12));
      if (labels[0].textContent !== now) labels.forEach((label) => { label.textContent = now; });
      rows.forEach((row, n) => row.toggleAttribute("data-now", n === near));
      stops.forEach((stop, n) => stop.toggleAttribute("data-past", n <= near));
    };
    const stop = isLite()
      ? watchPassed(rows, LINE, (n) => show(Math.max(0, n - 1) / (rows.length - 1)))
      : onDesktop(({ ScrollTrigger }) => {
          ScrollTrigger.create({
            trigger: rows[0],
            start: "center 62%",
            endTrigger: rows[rows.length - 1],
            end: "center 62%",
            onUpdate: (self) => show(self.progress),
            onRefresh: (self) => show(self.progress),
          });
        });
    return () => { stop?.(); size?.disconnect(); near?.disconnect(); tied.forEach((x) => x()); rows.forEach((row) => row.removeAttribute("data-now")); };
  }, [key, year, list]);

  return (
    <div ref={root} className={s.clock} aria-hidden="true">
      <svg viewBox="0 0 600 600">
        <defs>
          <linearGradient id="clock-metal" x1="0" x2="0.35" y1="0" y2="1">
            <stop offset="0" stopColor="#fff" /><stop offset="0.3" stopColor="#c4cec8" /><stop offset="0.48" stopColor="#5d6862" />
            <stop offset="0.56" stopColor="#f4f8f6" /><stop offset="0.8" stopColor="#9aa69f" /><stop offset="1" stopColor="#e9efec" />
          </linearGradient>
          {/* Dark, bright, dark across the width: a rod looks round from any angle. */}
          <linearGradient id="clock-rod" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#66716b" /><stop offset="0.3" stopColor="#fff" /><stop offset="0.55" stopColor="#dbe3df" /><stop offset="0.72" stopColor="#4a554f" /><stop offset="1" stopColor="#b9c4be" />
          </linearGradient>
        </defs>
        {Array.from({ length: 60 }, (_, i) => {
          const [x1, y1] = at(i / 5, 208);
          const [x2, y2] = at(i / 5, i % 5 ? 202 : 190);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={i % 5 ? s.minuteTick : s.tick} />;
        })}
        {names.map((n, i) => {
          const [x, y] = at(i * 3, 158);
          return <text key={n} x={x} y={y} className={s.number}>{n}</text>;
        })}
        <circle cx="300" cy="300" r={R} className={s.track} />
      </svg>
      <svg viewBox="0 0 600 600" data-pour="" className={s.turns} style={{ transform: `rotate(${(months[0] - TAIL) * 30 - 90}deg)` }}>
        <circle
          cx="300" cy="300" r={R} className={s.pour} stroke="url(#clock-metal)" pathLength={12}
          strokeDasharray={`${TAIL} 12`}
        />
      </svg>
      <svg viewBox="0 0 600 600" className={s.over}>
        {months.map((m, i) => {
          const [cx, cy] = at(m, R);
          return <circle key={i} data-stop="" cx={cx} cy={cy} r="7" className={s.stop} />;
        })}
      </svg>
      <svg viewBox="0 0 600 600" data-month="" className={`${s.hand} ${s.turns}`} style={{ transform: `rotate(${months[0] * 30}deg)` }}>
          <path d="M297.5 336 L298 112 Q300 106 302 112 L302.5 336 Q300 342 297.5 336Z" fill="url(#clock-rod)" />
      </svg>
      {/* The short hand is a drop on its way out from the middle. */}
      <svg viewBox="0 0 600 600" data-years="" className={`${s.hand} ${s.turns}`} style={{ transform: `rotate(${hourAt(months[0])}deg)` }}>
          <path d="M294 344 C293 300 294.500 250 293 214 C292 198 283 192 283 177 C283 166 290 159 300 159 C310 159 317 166 317 177 C317 192 308 198 307 214 C305.500 250 307 300 306 344 Q300 354 294 344Z" fill="url(#clock-rod)" />
      </svg>
      <svg viewBox="0 0 600 600" className={s.over}>
        {[`${s.year} ${s.edge}`, s.year].map((look) => <text key={look} data-label="" x="300" y="218" className={look}>{year + Math.floor(months[0] / 12)}</text>)}
        <circle cx="300" cy="300" r="15" fill="url(#clock-metal)" />
        <circle cx="300" cy="300" r="5" fill="#1b2420" />
      </svg>
    </div>
  );
}
