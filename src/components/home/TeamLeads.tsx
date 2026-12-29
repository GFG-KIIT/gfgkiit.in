"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { isLite } from "@/lib/lite";
import { calm } from "@/lib/scrub";
import { Cast } from "@/components/members/Cast";
import styles from "./team.module.css";

type Lead = { name: string; avatar?: string; domain: string };

/** How far a bead is from the swollen one decides what it does: swell, get swallowed, or lean in. */
const reach = (i: number, on: number | null) => (on === null || Math.abs(i - on) > 2 ? undefined : i - on);

export function TeamLeads({ leads }: { leads: Lead[] }) {
  const [on, setOn] = useState<number | null>(null);
  const list = useRef<HTMLUListElement>(null);

  // No hover on touch, so the row crossing the middle of the screen gets the swell.
  useEffect(() => {
    if (!isLite() || calm()) return;
    const rows = [...list.current!.children];
    const eye = new IntersectionObserver((entries) => entries.forEach((e) => {
      const i = rows.indexOf(e.target);
      setOn((was) => (e.isIntersecting ? i : was === i ? null : was));
    }), { rootMargin: "-50% 0px -50% 0px" });
    rows.forEach((r) => eye.observe(r));
    return () => eye.disconnect();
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
