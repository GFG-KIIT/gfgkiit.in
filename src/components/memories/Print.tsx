import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { seeded } from "@/lib/motion-store";
import type { Photo } from "@/lib/content";
import styles from "./print.module.css";

const lean = (seed: string) => (seeded([...seed].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 3))() - 0.5) * 3.2;

/** A photo print held up by a bead of metal. Without a photo it's a blank one, waiting. */
export function Print({ photo, sizes, eager, children }: { photo?: Photo; sizes?: string; eager?: boolean; /** Written on the paper under the picture. */ children?: ReactNode }) {
  return (
    <div className={styles.print} data-light data-blank={photo ? undefined : ""} style={{ "--lean": `${lean(photo?.src ?? "blank").toFixed(2)}deg` } as CSSProperties}>
      <span className={styles.bead} aria-hidden="true" />
      <div className={styles.picture} data-print>
        {photo && <Image src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} sizes={sizes} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} />}
      </div>
      {children && <div className={styles.words}>{children}</div>}
    </div>
  );
}
