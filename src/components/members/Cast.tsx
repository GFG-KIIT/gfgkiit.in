import { initials } from "@/lib/content";
import styles from "./cast.module.css";

/** Three pours, picked by name, so a wall of people without photos doesn't turn into one repeated coin. */
const pours = ["chrome", "glass", "dark"] as const;
const pour = (name: string) => pours[[...name].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7) % pours.length];

/** Someone without a photo: their initials standing up out of the metal. Fills whatever holds it, and the name is always written beside it. */
export function Cast({ name }: { name: string }) {
  return <span className={styles.cast} data-pour={pour(name)} aria-hidden="true"><b>{initials(name)}</b></span>;
}
