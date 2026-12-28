import "server-only";
import { after } from "next/server";
import { flushMail } from "@/lib/mail";
import { syncSheet } from "@/lib/sheets";

/** Once the answer is on its way: send what's waiting, and update that event's sheet. If either fails, the nightly job tries again and nobody's booking notices. */
export function afterwards(eventId?: string) {
  after(() => flushMail().catch(() => console.error("mail: flush failed")));
  if (eventId) after(() => syncSheet(eventId).catch(() => console.error("sheets: sync failed")));
}
