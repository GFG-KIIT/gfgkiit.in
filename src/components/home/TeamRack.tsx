"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { isLite, onDesktop } from "@/lib/lite";
import { clamp, motion } from "@/lib/motion-store";
import { swing } from "@/lib/scrub";
import styles from "./team.module.css";

type Spring = { x: number; v: number; to: number };
const spring = (): Spring => ({ x: 0, v: 0, to: 0 });
const step = (s: Spring, stiffness: number, damping: number, dt: number) => {
  s.v += (stiffness * (s.to - s.x) - damping * s.v) * dt;
  s.x += s.v * dt;
};

/** Each pass has a tilt that follows the pointer and a swing you can knock by brushing past. Scrolling the page or the rack rocks them too. On a phone each pass is one flat picture: the browser tilts it with the scroll (end of team.module.css), and a push sets it swinging. */
export function TeamRack({ count, children }: { count: number; children: ReactNode }) {
  const rack = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!isLite()) return;
    const el = rack.current!, passes = [...el.querySelectorAll<HTMLElement>("[data-pass]")];
    const shown = new Set<HTMLElement>();
    const push = (force: number) => shown.forEach((li) => swing(li.firstElementChild as HTMLElement, force * (passes.indexOf(li) % 2 ? 1 : 0.8) * Math.min(1, 380 / li.offsetHeight)));
    let y = scrollY, x = el.scrollLeft, on = false;
    // Coming into view, the page coming to rest, and the rack coming to rest each give them a knock.
    const eye = new IntersectionObserver((entries) => entries.forEach((e) => {
      const li = e.target as HTMLElement;
      if (!e.isIntersecting) return shown.delete(li);
      shown.add(li);
      swing(li.firstElementChild as HTMLElement, passes.indexOf(li) % 2 ? 7 : -6);
    }), { threshold: 0.25 });
    passes.forEach((li) => eye.observe(li));
    const page = () => { const by = scrollY - y; y = scrollY; if (on && shown.size) push(clamp(by / 160, -4, 4)); on = true; };
    const side = () => { const by = el.scrollLeft - x; x = el.scrollLeft; push(clamp(by / 28, -9, 9)); };
    const tap = (e: PointerEvent) => {
      const li = (e.target as Element).closest<HTMLElement>("[data-pass]");
      if (!li) return;
      const box = li.getBoundingClientRect();
      swing(li.firstElementChild as HTMLElement, e.clientX > box.left + box.width / 2 ? 6 : -6);
    };
    addEventListener("scrollend", page);
    el.addEventListener("scrollend", side);
    el.addEventListener("click", tap as EventListener);
    return () => { eye.disconnect(); removeEventListener("scrollend", page); el.removeEventListener("scrollend", side); el.removeEventListener("click", tap as EventListener); };
  }, []);

  useEffect(() => onDesktop(({ gsap }) => {
    const el = rack.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const passes = [...el.querySelectorAll<HTMLElement>("[data-pass]")].map((li) => ({ li, tiltX: spring(), tiltY: spring(), swing: spring(), over: false, reach: 1, last: "" }));
    // The same angle at the end of a longer strap travels further, so long straps turn less and nobody collides.
    const measure = () => passes.forEach((p) => (p.reach = Math.min(1, 380 / p.li.offsetHeight)));
    measure();
    window.addEventListener("resize", measure);
    const undo: (() => void)[] = [() => window.removeEventListener("resize", measure)];
    for (const p of passes) {
      const move = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        const box = p.li.getBoundingClientRect();
        const top = parseFloat(getComputedStyle(p.li).paddingTop);
        p.tiltY.to = clamp((e.clientX - box.left) / box.width - 0.5, -0.5, 0.5) * 26;
        p.tiltX.to = clamp((e.clientY - box.top - top) / (box.height - top) - 0.5, -0.5, 0.5) * -20;
        // Only the first touch knocks it. After that the pointer is holding it.
        if (!p.over) p.swing.v -= clamp(e.movementX, -30, 30) * 0.9 * p.reach;
        p.over = true;
      };
      const leave = () => {
        p.over = false;
        p.tiltX.to = p.tiltY.to = 0;
      };
      p.li.addEventListener("pointermove", move);
      p.li.addEventListener("pointerleave", leave);
      undo.push(() => {
        p.li.removeEventListener("pointermove", move);
        p.li.removeEventListener("pointerleave", leave);
      });
    }

    let slid = el.scrollLeft;
    const tick = (_: number, delta: number) => {
      const dt = Math.min(delta, 32) / 1000;
      const push = clamp((el.scrollLeft - slid) / Math.max(delta, 8), -3, 3);
      slid = el.scrollLeft;
      const rock = clamp(motion.velocity / 1800, -1, 1);
      passes.forEach((p, i) => {
        if (!p.over) p.tiltX.to = rock * 9;
        // Neighbours lean slightly different amounts, or six passes would swing like one board.
        p.swing.to = (push * 2.4 + rock * (i % 2 ? 1.1 : -0.8)) * p.reach;
        step(p.tiltX, 130, 14, dt);
        step(p.tiltY, 130, 14, dt);
        step(p.swing, 38, 3.4, dt);
        const next = `${p.tiltX.x.toFixed(2)},${p.tiltY.x.toFixed(2)},${p.swing.x.toFixed(2)}`;
        if (next === p.last) return;
        p.last = next;
        const [x, y, z] = next.split(",");
        p.li.style.setProperty("--tx", x);
        p.li.style.setProperty("--ty", y);
        p.li.style.setProperty("--tz", z);
      });
    };

    let running = false;
    const run = (on: boolean) => {
      if (on === running) return;
      running = on;
      if (on) gsap.ticker.add(tick);
      else gsap.ticker.remove(tick);
    };
    const seen = new IntersectionObserver(([e]) => run(e.isIntersecting), { rootMargin: "120px" });
    seen.observe(el);
    return () => {
      seen.disconnect();
      run(false);
      undo.forEach((f) => f());
      passes.forEach(({ li }) => ["--tx", "--ty", "--tz"].forEach((v) => li.style.removeProperty(v)));
    };
  }), []);

  return (
    <div className={styles.rackWrap}>
      <span className={styles.rail} aria-hidden="true" />
      {/* Up to six fit on screen at once. More than that and the rack slides, on any screen. */}
      <ul ref={rack} className={styles.rack} data-count={count} data-fit={count <= 6 ? "" : undefined}>{children}</ul>
    </div>
  );
}
