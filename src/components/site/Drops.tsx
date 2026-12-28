"use client";

import { motion as m, useReducedMotion } from "motion/react";
import styles from "./header.module.css";

/** Two drops chase the page you're on. The filter melts them together on the way, so they stretch like liquid. Phones have no bar, so they never download this. */
export default function Drops({ x, w }: { x: number; w: number }) {
  const still = useReducedMotion();
  const move = (stiffness: number, damping: number) => (still ? { duration: 0 } : { type: "spring" as const, stiffness, damping });
  return (
    <div className={styles.drops} aria-hidden="true">
      <m.i initial={false} animate={{ x, width: w }} transition={move(420, 34)} />
      <m.i initial={false} animate={{ x: x + w * 0.2, width: w * 0.6 }} transition={move(130, 19)} />
    </div>
  );
}
