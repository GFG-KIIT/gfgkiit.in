"use client";

import { useEffect, useMemo, useRef } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "motion/react";
import { LOGO_ARCS, LOGO_ARC_WIDTH, LOGO_BAR, LOGO_BAR_WIDTH, LOGO_BOX, Logo } from "@/components/site/Logo";
import { Ink } from "./Ink";
import { beads, type Draw } from "./ink";
import styles from "./join.module.css";

// Leaves a margin, so the metal can round off at the mark's own edges too.
const drawMark: Draw = (c, w, h) => {
  const s = (w * 0.94) / LOGO_BOX.w;
  c.translate(w * 0.03, (h - LOGO_BOX.h * s) / 2);
  c.scale(s, s);
  c.lineWidth = LOGO_ARC_WIDTH;
  c.stroke(new Path2D(LOGO_ARCS));
  c.lineWidth = LOGO_BAR_WIDTH;
  c.stroke(new Path2D(LOGO_BAR));
  return (LOGO_ARC_WIDTH / 2) * s;
};

const drawName = (name: string): Draw => (c, w, h) => {
  const family = getComputedStyle(document.body).getPropertyValue("--font-display") || "sans-serif";
  const at = (px: number) => { c.font = `800 ${px}px ${family}, sans-serif`; return c.measureText(name).width; };
  const biggest = w * 0.27;
  const px = Math.min(biggest, (biggest * w * 0.98) / at(biggest));
  at(px);
  c.textBaseline = "alphabetic";
  c.fillText(name, 0, h * 0.8);
  for (const [x, y, r] of beads(name, w, h)) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  return px * 0.095;
};

/** The glass pass. A new `name` pours into the shape of the old one. `label` is the whole pass in words, for people who can't see it. */
export function Pass({ name, line, note, label }: { name: string; line?: string; note?: string; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();
  const x = useSpring(-0.25, { stiffness: 90, damping: 18 });
  const y = useSpring(0.1, { stiffness: 90, damping: 18 });
  const light = useMemo(() => ({ x, y }), [x, y]);
  const ink = useMemo(() => drawName(name), [name]);

  const rotateY = useTransform(x, [-1, 1], [-9, 9]);
  const rotateX = useTransform(y, [-1, 1], [-7, 7]);
  const glareX = useTransform(x, [-1, 1], ["-32%", "32%"]);
  const glareY = useTransform(y, [-1, 1], ["22%", "-22%"]);

  // The light follows a mouse anywhere near the pass. On touch it follows the scroll instead.
  useEffect(() => {
    if (still) return;
    const area = box.current!.closest("section")!;
    // A scroll can still arrive just after the page is left, when the pass is already gone.
    const aim = (cx: number, cy: number) => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const reach = Math.max(r.width, 420);
      x.set(Math.max(-1, Math.min(1, (cx - r.left - r.width / 2) / reach)));
      y.set(Math.max(-1, Math.min(1, (r.top + r.height / 2 - cy) / reach)));
    };
    const onMove = (e: PointerEvent) => { if (e.pointerType === "mouse") aim(e.clientX, e.clientY); };
    const onScroll = () => {
      const r = box.current?.getBoundingClientRect();
      if (r && r.bottom > 0 && r.top < innerHeight) aim(r.left + r.width / 2 + (r.top + r.height / 2 - innerHeight / 2) * 0.7, innerHeight / 2);
    };
    const touch = matchMedia("(hover: none)").matches;
    area.addEventListener("pointermove", onMove, { passive: true });
    if (touch) addEventListener("scroll", onScroll, { passive: true });
    return () => {
      area.removeEventListener("pointermove", onMove);
      removeEventListener("scroll", onScroll);
    };
  }, [still, x, y]);

  return (
    <div className={styles.stand}>
      <motion.div ref={box} className={styles.pass} role="img" aria-label={label} style={{ rotateX, rotateY, transformPerspective: 1100 }}>
        <span className={styles.slot} />
        <div className={styles.mark}>
          <Logo />
          <Ink draw={drawMark} light={light} />
        </div>
        <div className={styles.name}>
          <span>{name}</span>
          <Ink draw={ink} light={light} />
        </div>
        <p className={styles.domain}>{line}</p>
        <p className={styles.first}>{note}</p>
        <motion.span className={styles.glare} style={{ x: glareX, y: glareY }} />
      </motion.div>
    </div>
  );
}
