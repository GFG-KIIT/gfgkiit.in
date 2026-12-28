import type { CSSProperties } from "react";
import { seeded } from "@/lib/motion-store";

/** How far the two pieces overlap along the tear, in pixels. Matches --tear in ticket.module.css. */
const DEPTH = 16;

/** One ragged line shared by both pieces, so they'd still fit. Seeded by name: a ticket is always torn the same way. */
export function tear(seed: string) {
  const random = seeded([...seed].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 11));
  const steps = 26;
  let at = DEPTH / 2;
  const line = Array.from({ length: steps + 1 }, (_, i) => {
    at += (random() - 0.5) * 9 + (DEPTH / 2 - at) * 0.24;
    const jag = i % steps ? (random() - 0.5) * 0.6 : 0;
    return { along: `${(((i + jag) / steps) * 100).toFixed(2)}%`, across: `${Math.min(DEPTH, Math.max(0, at)).toFixed(1)}px` };
  });
  const far = (v: string) => `calc(100% - ${DEPTH}px + ${v})`;
  const poly = (points: string[]) => `polygon(${points.join(",")})`;
  return {
    "--body-side": poly(["0 0", ...line.map((p) => `${far(p.across)} ${p.along}`), "0 100%"]),
    "--stub-side": poly(["100% 0", ...line.map((p) => `${p.across} ${p.along}`), "100% 100%"]),
    "--body-below": poly(["0 0", ...line.map((p) => `${p.along} ${far(p.across)}`), "100% 0"]),
    "--stub-above": poly(["0 100%", ...line.map((p) => `${p.along} ${p.across}`), "100% 100%"]),
    "--lean": `${(1.6 + random() * 2.4).toFixed(2)}deg`,
    "--apart": `${(10 + random() * 12).toFixed(1)}px`,
  } as CSSProperties;
}
