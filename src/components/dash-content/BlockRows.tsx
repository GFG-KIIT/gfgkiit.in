import type { ReactNode } from "react";
import styles from "./content.module.css";

/** One group of fields per item, with its name as the legend. */
export const BlockRows = ({ names, children }: { names: string[]; children: (i: number) => ReactNode }) =>
  names.map((name, i) => (
    <fieldset key={name} className={styles.block}>
      <legend>{name}</legend>
      {children(i)}
    </fieldset>
  ));
/** [{title}] becomes {"title-0": …}, the names the form's fields go by. */
export const spread = (rows: Record<string, string>[] | null) =>
  Object.fromEntries((rows ?? []).flatMap((row, i) => Object.entries(row).map(([name, value]) => [`${name}-${i}`, value])));
