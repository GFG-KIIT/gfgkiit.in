import Image from "next/image";
import type { CSSProperties } from "react";
import type { Photo } from "@/lib/content";
import { Near } from "@/components/site/Near";
import { puddle } from "./puddle";
import styles from "./puddle.module.css";

/** A photo lying in a round pool of metal. Wrap it in anything with `data-pool` and it sloshes when that is hovered. */
export function Puddle({ photo, seed, sizes, wide }: { photo: Photo; seed: string; sizes: string; wide?: boolean }) {
  return (
    <div className={styles.puddle} style={{ "--rest": puddle(seed), "--slosh": puddle(seed, 1), aspectRatio: wide ? 1.5 : 1 } as CSSProperties}>
      <Near />
      <span className={styles.rim} />
      <div className={styles.print}>
        <Image src={photo.src} alt={photo.alt} fill sizes={sizes} />
      </div>
    </div>
  );
}
