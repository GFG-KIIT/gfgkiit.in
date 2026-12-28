"use client";
import { useState } from "react";
import styles from "./dash.module.css";

/** Decoration: always set the person's name beside it. Falls back to initials when there is no picture, or it won't load. */
export function Avatar({ name, src, size = 36 }: { name: string; src?: string | null; size?: number }) {
  const [broken, setBroken] = useState<string | null>(null);
  const words = name.trim().split(/\s+/);
  const initials = [words[0], words.length > 1 ? words[words.length - 1] : ""].map((w) => Array.from(w ?? "")[0] ?? "").join("").toUpperCase();
  return (
    <span className={styles.avatar} aria-hidden="true" style={{ width: size, height: size, fontSize: Math.max(12, size * 0.38) }}>
      {src && src !== broken ? (
        // Pictures come from Google or our own storage, already small. The ref catches one that failed before React arrived.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" width={size} height={size} referrerPolicy="no-referrer" loading="lazy" onError={() => setBroken(src)} ref={(el) => { if (el?.complete && !el.naturalWidth) setBroken(src); }} />
      ) : initials}
    </span>
  );
}
