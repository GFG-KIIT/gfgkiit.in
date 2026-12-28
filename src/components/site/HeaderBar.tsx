"use client";

import { motion as m, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Logo } from "./Logo";
import { ThemeToggle } from "./theme/ThemeToggle";
import styles from "./header.module.css";

/** Two drops chase the page you're on. The filter melts them together on the way, so they stretch like liquid. */
export function HeaderBar({ name, nav, corner, account }: { name: string; nav: { label: string; href: string }[]; /** The right end of the bar. */ corner: ReactNode; /** The last line of the phone menu. */ account?: ReactNode }) {
  const path = usePathname();
  const still = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(path);
  const panel = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [drop, setDrop] = useState<{ x: number; w: number } | null>(null);
  const bar = useRef<HTMLUListElement>(null);
  const current = nav.find((l) => (l.href === "/" ? path === "/" : path.startsWith(l.href)))?.href;

  if (seen !== path) {
    setSeen(path);
    setOpen(false);
  }

  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const place = () => {
      const a = el.querySelector<HTMLElement>("[aria-current=page]");
      setDrop(a?.offsetWidth ? { x: a.offsetLeft, w: a.offsetWidth } : null);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [current]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    const away = (e: PointerEvent) => {
      if (!panel.current?.contains(e.target as Node) && !toggle.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", away);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", away);
    };
  }, [open]);

  const links = nav.map((l) => (
    <li key={l.href}>
      <Link href={l.href} aria-current={l.href === current ? "page" : undefined}>
        {l.label}
      </Link>
    </li>
  ));
  const move = (stiffness: number, damping: number) => (still ? { duration: 0 } : { type: "spring" as const, stiffness, damping });

  return (
    <header className={styles.header}>
      <a className={styles.skip} href="#main">
        Skip to the content
      </a>
      <Link href="/" className={styles.name} aria-label={`${name}, home`}>
        <Logo />
        <span>{name}</span>
      </Link>
      <nav aria-label="Main" className={styles.bar} data-drop={drop ? "" : undefined}>
        <svg width="0" height="0" aria-hidden="true">
          <filter id="melt">
            <feGaussianBlur in="SourceGraphic" stdDeviation="6" />
            <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" />
          </filter>
        </svg>
        {drop && (
          <div className={styles.drops} aria-hidden="true">
            <m.i initial={false} animate={{ x: drop.x, width: drop.w }} transition={move(420, 34)} />
            <m.i initial={false} animate={{ x: drop.x + drop.w * 0.2, width: drop.w * 0.6 }} transition={move(130, 19)} />
          </div>
        )}
        <ul ref={bar}>{links}</ul>
      </nav>
      <div className={styles.end}>
        <ThemeToggle className={styles.light} />
        {corner}
        <button ref={toggle} type="button" className={styles.toggle} aria-expanded={open} aria-controls="menu" onClick={() => setOpen((v) => !v)}>
          {open ? "Close" : "Menu"}
        </button>
      </div>
      <div ref={panel} id="menu" className={styles.menu} data-open={open || undefined} data-lenis-prevent>
        <nav aria-label="Main, small screens">
          <ul onClick={() => setOpen(false)}>{links}{account}</ul>
        </nav>
      </div>
    </header>
  );
}
