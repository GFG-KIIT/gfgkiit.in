"use client";

import { useEffect, useRef, useState } from "react";
import { LOGO_ARCS, LOGO_ARC_WIDTH, LOGO_BAR, LOGO_BAR_WIDTH, LOGO_BOX } from "../Logo";
import styles from "../loader.module.css";
import { paint, play } from "./play";
import { FRAG, VERT } from "./shader";

const SHEEN = [[0, "#59635e"], [0.17, "#dfe6e2"], [0.31, "#9aa59f"], [0.47, "#2c3530"], [0.53, "#18201c"], [0.68, "#7d8983"], [0.82, "#dde4e0"], [1, "#4d5852"]] as const;

export function Screen({ name }: { name: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);

  // The show runs by itself, usually from before React arrives. This passes on what React missed, and clears up afterwards.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const announce = () => {
      const html = document.documentElement;
      if (html.dataset.loaded) return;
      html.dataset.loaded = "1";
      window.dispatchEvent(new Event("gfg:loaded"));
    };
    const close = () => {
      announce();
      setGone(true);
    };
    el.dataset.ready = "";
    el.addEventListener("done", close);
    // One frame later, so everything else on the page is already listening.
    const frame = requestAnimationFrame(() => {
      const { state, opening } = el.dataset;
      if (!state || state === "done") close();
      else if (state === "leave" || opening !== undefined) announce();
    });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("done", close);
    };
  }, []);

  if (gone) return null;
  return (
    <>
      <div ref={root} className={styles.screen} aria-hidden="true" suppressHydrationWarning>
        <canvas className={styles.canvas} suppressHydrationWarning />
        <svg className={styles.plain} viewBox={`0 0 ${LOGO_BOX.w} ${LOGO_BOX.h}`} fill="none">
          {/* one sheen for the arcs, one squeezed into the bar */}
          {[["arcs", 0, LOGO_BOX.h], ["bar", 138, 186]].map(([id, y1, y2]) => (
            <linearGradient key={id} id={`loader-${id}`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={y1} y2={y2}>
              {SHEEN.map(([at, color]) => <stop key={at} offset={at} stopColor={color} />)}
            </linearGradient>
          ))}
          <path d={LOGO_ARCS} strokeWidth={LOGO_ARC_WIDTH} stroke="url(#loader-arcs)" />
          <path d={LOGO_BAR} strokeWidth={LOGO_BAR_WIDTH} stroke="url(#loader-bar)" />
        </svg>
        <p className={styles.name}>{name}</p>
      </div>
      <script
        type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: typeof window === "undefined" ? `(${play})(${paint},${JSON.stringify(VERT)},${JSON.stringify(FRAG)})` : "" }}
      />
    </>
  );
}
