/* eslint-disable @next/next/no-img-element -- drawn at their own proportions, the way the home page does it */
import type { CSSProperties } from "react";
import styles from "./content.module.css";

export type Logo = { id: string; name: string; logo: string; scale: number };
/** The logos in one colour on the dark band, sized exactly as on the home page, only smaller. */
export const LogoWall = ({ logos, mine }: { logos: Logo[]; mine?: string }) => (
  <ul role="list" className={styles.wall}>
    {logos.map((l) => (
      <li key={l.id} data-mine={l.id === mine || undefined}>
        <img src={l.logo} alt={l.name} style={{ "--scale": l.scale } as CSSProperties} />
      </li>
    ))}
  </ul>
);
