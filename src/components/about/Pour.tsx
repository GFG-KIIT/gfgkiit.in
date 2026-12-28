"use client";

import { useEffect, useRef } from "react";
import { animate } from "motion";
import { isLite, onDesktop } from "@/lib/lite";
import { paintTube, paintTubeSoon } from "./tube";
import styles from "./pour.module.css";

const pour = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);

/**
 * A stream of metal that runs through every [data-bead] in its parent, wherever the layout puts them. `radii` are in CSS pixels, one per bead.
 * Drawn on a plain 2D canvas and only when something changes. Without it, the beads draw themselves in CSS.
 */
export function Pour({ radii, thread = 3 }: { radii: number[]; thread?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const set = useRef<(next: number[]) => void>(null);
  const first = useRef(radii);

  useEffect(() => {
    const canvas = ref.current!;
    const host = canvas.parentElement!;
    const ctx = canvas.getContext("2d")!;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let now = [...first.current];
    let light = 0;
    let spots: { x: number; y: number }[] = [];
    let box = { x: 0, y: 0, w: 0, h: 0, down: false };
    let dpr = 1;
    let seen = false;
    let moving = false;
    let later: (() => void) | undefined;
    let tween: ReturnType<typeof animate> | undefined;

    const draw = () => {
      if (!spots.length || !canvas.width) return;
      const beads = spots.map((s, i) => ({
        at: (box.down ? s.y - box.y : s.x - box.x) * dpr,
        across: (box.down ? s.x - box.x : s.y - box.y) * dpr,
        r: now[i] * dpr,
      }));
      later?.();
      if (isLite() && !moving) later = paintTubeSoon(ctx, beads, thread * dpr, light, box.down);
      else paintTube(ctx, beads, thread * dpr, light, box.down);
    };
    /** One pixel per pixel while it moves, full sharpness when it lands. A quarter of the work on a phone. */
    const sharpen = (to: number) => {
      dpr = to;
      canvas.width = Math.round(box.w * dpr);
      canvas.height = Math.round(box.h * dpr);
      draw();
    };
    const measure = () => {
      const h = host.getBoundingClientRect();
      if (!h.width) return;
      spots = [...host.querySelectorAll("[data-bead]")].map((el) => {
        const b = el.getBoundingClientRect();
        return { x: b.left + b.width / 2 - h.left, y: b.top + b.height / 2 - h.top };
      });
      const xs = spots.map((s) => s.x);
      const ys = spots.map((s) => s.y);
      const down = Math.max(...ys) - Math.min(...ys) > Math.max(...xs) - Math.min(...xs);
      const room = 88;
      const across = down ? xs : ys;
      const from = Math.min(...across) - room;
      const size = Math.max(...across) + room - from;
      box = down ? { x: from, y: 0, w: size, h: h.height, down } : { x: 0, y: from, w: h.width, h: size, down };
      canvas.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`;
      sharpen(Math.min(window.devicePixelRatio, 2));
      host.dataset.poured = "";
    };

    set.current = (next) => {
      // The first call, as the page opens, asks for what is already there.
      if (!moving && next.every((r, i) => r === now[i])) return;
      tween?.stop();
      if (still) {
        now = [...next];
        return draw();
      }
      const old = [...now];
      if (dpr > 1) sharpen(1);
      // The far end hears about it last.
      moving = true;
      tween = animate(0, 1, {
        duration: 1.1, ease: "linear", onUpdate: (t) => {
          now = next.map((r, i) => {
            const lag = (i / next.length) * 0.45;
            return old[i] + (r - old[i]) * pour(Math.min(Math.max((t - lag) / 0.55, 0), 1));
          });
          draw();
        },
        onComplete: () => { moving = false; sharpen(Math.min(window.devicePixelRatio, 2)); },
      });
    };

    const ro = new ResizeObserver(measure);
    ro.observe(host);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; });
    io.observe(host);
    // The softbox stays where it is, so its reflection slides as the metal goes by. Phones keep their frames for scrolling.
    const stop = still ? undefined : onDesktop(({ ScrollTrigger }) => { ScrollTrigger.create({
      trigger: host, start: "top bottom", end: "bottom top",
      onUpdate: (self) => {
        const next = (self.progress - 0.5) * 0.9;
        if (!seen || moving || Math.abs(next - light) < 0.008) return;
        light = next;
        draw();
      },
    }); });
    return () => {
      tween?.stop();
      later?.();
      stop?.();
      ro.disconnect();
      io.disconnect();
      set.current = null;
    };
  }, [thread]);

  const key = radii.join();
  useEffect(() => {
    const next = key.split(",").map(Number);
    first.current = next;
    set.current?.(next);
  }, [key]);

  return <canvas ref={ref} className={styles.pour} aria-hidden="true" />;
}
