import { showMoney } from "@/components/dash";
import styles from "./money.module.css";

/** Whole paise, so plain subtraction is exact. */
export function Left({ planned, spent }: { planned: string; spent: string }) {
  const left = Number(planned) - Number(spent);
  return left < 0 ? <span className={styles.over}>{showMoney(-left)} over</span> : showMoney(left);
}
