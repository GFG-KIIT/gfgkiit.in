"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Cast } from "@/components/members/Cast";
import styles from "./team.module.css";

type Lead = { name: string; avatar?: string; domain: string };

/** How far a bead is from the swollen one decides what it does: swell, get swallowed, or lean in. */
const reach = (i: number, on: number | null) => (on === null || Math.abs(i - on) > 2 ? undefined : i - on);

export function TeamLeads({ leads }: { leads: Lead[] }) {
  const list = useRef<HTMLUListElement>(null);
  const [on, setOn] = useState<number | null>(null);

  // No hover on touch, so the row crossing the middle of the screen gets the swell.
  useEffect(() => {
    if (!window.matchMedia("(hover: none) and (prefers-reduced-motion: no-preference)").matches) return;
    const read = () => {
      const box = list.current!.getBoundingClientRect();
      const row = Math.floor(((window.innerHeight * 0.5 - box.top) / box.height) * leads.length);
      setOn(row >= 0 && row < leads.length ? row : null);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    return () => window.removeEventListener("scroll", read);
  }, [leads.length]);

  const beads = (kind: string, face: boolean) => (
    <div className={kind}>
      {leads.map((l, i) => (
        <span key={i} data-reach={reach(i, on)}>
          <i>{face && (l.avatar ? <Image src={l.avatar} alt="" fill sizes="160px" /> : <Cast name={l.name} />)}</i>
        </span>
      ))}
    </div>
  );

  return (
    <div className={styles.board} onPointerLeave={(e) => e.pointerType === "mouse" && setOn(null)}>
      <div className={styles.string} aria-hidden="true">
        {beads(styles.metal, false)}
        {beads(styles.faces, true)}
        <svg width="0" height="0">
          <filter id="team-merge" x="-20%" y="-5%" width="140%" height="110%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="9" result="soft" />
            <feColorMatrix in="soft" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -11" result="skin" />
            <feComposite in="SourceGraphic" in2="skin" operator="atop" />
          </filter>
        </svg>
      </div>
      <ul ref={list} className={styles.rows}>
        {leads.map((l, i) => (
          <li key={i} data-on={i === on || undefined} onPointerEnter={(e) => e.pointerType === "mouse" && setOn(i)}>
            <span className={styles.domain}>{l.domain}</span>
            <span className={styles.name}>{l.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
