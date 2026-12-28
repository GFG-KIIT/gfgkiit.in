"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { motion } from "@/lib/motion-store";

/** Lenis drives the wheel, GSAP's ticker drives Lenis, and scenes read the result from the motion store. */
export function SmoothScroll() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lenis = reduced ? null : new Lenis({ lerp: 0.11, anchors: true });
    lenis?.on("scroll", ScrollTrigger.update);

    let last = window.scrollY;
    const tick = (time: number, delta: number) => {
      lenis?.raf(time * 1000);
      const y = window.scrollY;
      const speed = ((y - last) / Math.max(delta, 8)) * 1000;
      motion.velocity += (speed - motion.velocity) * 0.18;
      motion.y = y;
      last = y;
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    // Fonts and images change where sections start. Measure again when the page changes height.
    let timer = 0;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => ScrollTrigger.refresh(), 160);
    });
    ro.observe(document.body);

    const onPointer = (e: PointerEvent) => {
      motion.pointer.px = e.clientX;
      motion.pointer.py = e.clientY;
      motion.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      motion.pointer.y = 1 - (e.clientY / window.innerHeight) * 2;
      motion.pointer.active = true;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    return () => {
      gsap.ticker.remove(tick);
      window.clearTimeout(timer);
      ro.disconnect();
      lenis?.destroy();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      motion.pointer.active = false;
      motion.velocity = 0;
    };
  }, []);
  return null;
}
