"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { animate as Animate } from "motion";
import { isLite } from "@/lib/lite";
import { scrub } from "@/lib/scrub";
import styles from "./alumni.module.css";

const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);

/**
 * A native sideways scroller, so touch, trackpad and arrow keys already work. This adds mouse dragging, the two buttons,
 * and the rolling: each medal turns by exactly the distance it travels.
 */
export function AlumniReel({ head, children }: { head: ReactNode; children: ReactNode }) {
  const reel = useRef<HTMLDivElement>(null);
  const step = useRef<(by: 1 | -1) => void>(() => {});
  const [end, setEnd] = useState<"start" | "end" | null>("start");

  // The company names further down never stop, but nobody needs them to run while they're off the screen.
  useEffect(() => {
    const names = reel.current!.closest("section")?.querySelector<HTMLElement>("[data-names]");
    if (!names) return;
    const eye = new IntersectionObserver(([e]) => names.toggleAttribute("data-away", !e.isIntersecting), { rootMargin: "200px" });
    eye.observe(names.parentElement!);
    return () => eye.disconnect();
  }, []);

  useEffect(() => {
    const el = reel.current!;
    const list = el.firstElementChild as HTMLElement;
    const items = [...list.children] as HTMLElement[];
    const turns = items.map((item) => item.querySelector<HTMLElement>("[data-turn]")!);
    // On a phone the browser rolls them itself. One that can't gets them rolled from here, like a computer.
    let rolling: (() => void)[] = [], near = !isLite();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rests: number[] = [];
    let radius = 1;
    let max = 0;

    const roll = () => {
      const x = el.scrollLeft;
      turns.forEach((turn, i) => {
        turn.style.transform = calm.matches || rolling.length ? "" : `rotate(${(rests[i] - x) / radius}rad)`;
      });
      setEnd(x < 4 ? "start" : x > max - 4 ? "end" : null);
    };
    const measure = () => {
      max = el.scrollWidth - el.clientWidth;
      rests = items.map((item) => item.offsetLeft - items[0].offsetLeft);
      radius = turns[0].offsetWidth / 2;
      rolling.forEach((stop) => stop());
      rolling = !isLite() || !near || max < 1 ? [] : turns.flatMap((turn, i) => scrub(turn, [rests[i], rests[i] - max].map((v) => ({ transform: `rotate(${v / radius}rad)` })), { source: el }) ?? []);
      roll();
    };

    // `at` may run past either end while dragging; the list gives a fifth of that.
    let at = 0;
    const place = (v: number) => {
      at = v;
      const inside = clamp(v, max);
      el.scrollLeft = inside;
      list.style.transform = v === inside ? "" : `translateX(${(inside - v) * 0.2}px)`;
    };
    // Only a computer drags and throws. A phone's own scrolling does the rest.
    let animate: typeof Animate | undefined;
    if (!isLite()) import("motion").then((lib) => { animate = lib.animate; });
    let glide: ReturnType<typeof Animate> | null = null;
    let goal: number | null = null;
    const halt = () => {
      glide?.stop();
      glide = null;
      goal = null;
    };
    const settle = () => {
      halt();
      list.style.transform = "";
      el.style.scrollSnapType = "";
    };
    const glideTo = (to: number, velocity = 0) => {
      halt();
      if (calm.matches) {
        place(to);
        return settle();
      }
      if (!animate) {
        list.style.transform = "";
        el.style.scrollSnapType = "";
        return el.scrollTo({ left: to, behavior: "smooth" });
      }
      el.style.scrollSnapType = "none";
      goal = to;
      glide = animate(at, to, { type: "spring", visualDuration: 0.75, bounce: 0, velocity, onUpdate: place, onComplete: settle });
    };
    const nearest = (x: number) => rests.reduce((best, r, i) => (Math.abs(r - x) < Math.abs(rests[best] - x) ? i : best), 0);
    const stop = (i: number) => clamp(rests[clamp(i, rests.length - 1)], max);
    step.current = (by) => {
      const from = goal ?? el.scrollLeft;
      if (!glide) at = el.scrollLeft;
      glideTo(stop(nearest(from) + by));
    };

    let drag: { id: number; x: number; from: number; live: boolean; trail: [time: number, x: number][] } | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return settle();
      if (e.button !== 0) return;
      if (!glide) at = el.scrollLeft;
      halt();
      drag = { id: e.pointerId, x: e.clientX, from: at, live: false, trail: [[e.timeStamp, e.clientX]] };
    };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.live) {
        if (Math.abs(e.clientX - drag.x) < 4) return;
        drag.live = true;
        el.setPointerCapture(e.pointerId);
        el.dataset.dragging = "";
        el.style.scrollSnapType = "none";
        window.getSelection()?.removeAllRanges();
      }
      drag.trail = [...drag.trail.filter(([t]) => e.timeStamp - t < 90), [e.timeStamp, e.clientX]];
      place(drag.from + drag.x - e.clientX);
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const recent = drag.trail.filter(([t]) => e.timeStamp - t < 90);
      const [t, x] = recent[0] ?? [e.timeStamp, e.clientX];
      const velocity = e.timeStamp - t > 8 ? ((x - e.clientX) / (e.timeStamp - t)) * 1000 : 0;
      const home = nearest(drag.from);
      const moved = at - drag.from;
      let to = nearest(at + velocity * 0.2);
      // A short pull or a quick flick is enough to mean "next", unless the hand was already on its way back.
      if (to === home && moved * velocity >= 0 && (Math.abs(moved) > 48 || Math.abs(velocity) > 250)) to += Math.sign(moved);
      drag = null;
      delete el.dataset.dragging;
      glideTo(stop(to), velocity);
    };

    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; el.toggleAttribute("data-near", near); measure(); }, { rootMargin: "25% 0px" });
    if (isLite()) eye.observe(el);
    measure();
    el.addEventListener("scroll", roll, { passive: true });
    el.addEventListener("wheel", settle, { passive: true });
    el.addEventListener("keydown", settle);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      settle();
      ro.disconnect();
      eye.disconnect();
      rolling.forEach((stop) => stop());
      el.removeEventListener("scroll", roll);
      el.removeEventListener("wheel", settle);
      el.removeEventListener("keydown", settle);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, []);

  return (
    <>
      <div className={`wrap ${styles.head}`}>
        {head}
        <div className={styles.steps}>
          <button type="button" className={styles.knob} aria-label="Previous medal" aria-disabled={end === "start"} onClick={() => step.current(-1)}><ArrowLeft size={20} aria-hidden /></button>
          <button type="button" className={styles.knob} aria-label="Next medal" aria-disabled={end === "end"} onClick={() => step.current(1)}><ArrowRight size={20} aria-hidden /></button>
        </div>
      </div>
      <div ref={reel} className={styles.reel} tabIndex={0} role="region" aria-label="Alumni milestones" data-lenis-prevent-horizontal>
        {children}
      </div>
    </>
  );
}
