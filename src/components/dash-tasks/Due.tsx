import { Status } from "@/components/dash";
import { dueWords } from "./shared";

/** When it's due, in words. Late and today stand out; the rest is plain text. */
export function Due({ days, day }: { days: number | null; day: string | null }) {
  if (days === null || !day) return null;
  const words = dueWords(days, day);
  return days > 0 ? <time dateTime={day}>{words}</time> : <Status tone={days < 0 ? "bad" : "waiting"}><time dateTime={day}>{words}</time></Status>;
}
