"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion, type MotionValue } from "motion/react";
import { measure, paint, pour, soften, type Depth, type Draw } from "./ink";

type Props = {
  className?: string;
  /** Must be a stable function: a new one pours the metal into a new shape. */
  draw: Draw;
  light: { x: MotionValue<number>; y: MotionValue<number> };
};

/** Flat shapes in, liquid metal out. A plain 2D canvas that only works while something changes. */
export function Ink({ className, draw, light }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const now = useRef<Depth | null>(null);
  const still = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current!;
    const c = canvas.getContext("2d")!;
    let frame = 0, live = true, began = 0;
    let to: Depth, from: Depth | null, image: ImageData, bevel = 1;

    const step = (time: number) => {
      frame = 0;
      const t = from ? Math.min((time - (began ||= time)) / 620, 1) : 1;
      if (from && t < 1) {
        pour(from, to, t, bevel, now.current!);
        soften(now.current!, image.width);
        soften(now.current!, image.width);
      }
      else if (from) { from = null; now.current = to.slice(); }
      paint(c, image, now.current!, bevel, { x: light.x.get(), y: light.y.get() });
      if (from) ask();
    };
    const ask = () => { frame ||= requestAnimationFrame(step); };

    const cast = () => {
      // Always at twice the size: a flat screen gets smoother edges out of it.
      const scale = 2;
      const w = Math.round(canvas.clientWidth * scale), h = Math.round(canvas.clientHeight * scale);
      if (!w || !h || !live) return;
      ({ depth: to, thick: bevel } = measure(w, h, draw));
      image = c.createImageData(w, h);
      began = 0;
      // Same size as before: pour from whatever is there now, even mid-pour. New size: start over.
      from = !still && now.current?.length === to.length ? now.current.slice() : null;
      if (!from) now.current = to.slice();
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      canvas.dataset.ready = "";
      ask();
    };

    const size = new ResizeObserver(cast);
    document.fonts.ready.then(() => live && size.observe(canvas));
    const redraw = () => { if (now.current) ask(); };
    const stop = [light.x.on("change", redraw), light.y.on("change", redraw)];
    return () => {
      live = false;
      size.disconnect();
      cancelAnimationFrame(frame);
      stop.forEach((off) => off());
    };
  }, [draw, light, still]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
