import "server-only";
import { after } from "next/server";
import { asSystem } from "@/lib/db";
import { flushMail } from "@/lib/mail";
import { queueMail } from "@/lib/mail-queue";

/** Call it after the approval is saved, and so allowed. System work, because a lead may not read the address the mail goes to. Returns how many mails are new: nobody is welcomed twice. Null means it broke. */
export async function welcome(ids: string[]): Promise<number | null> {
  if (!ids.length) return 0;
  try {
    const fresh = await asSystem(async (tx) => {
      const people = await tx<{ id: string; name: string; domain: string; email: string }[]>`
        select p.id, p.name, p.domain, v.email from people p join people_private v on v.person_id = p.id
        where p.id in ${tx(ids)} and p.status = 'approved' and p.domain is not null`;
      for (const p of people) await queueMail(tx, p.email, "welcome", { name: p.name, domain: p.domain }, `welcome:${p.id}`);
      // A mail made in this transaction carries this transaction's time.
      const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from mail_queue where kind = 'welcome' and created_at = now()`;
      return n;
    });
    after(() => flushMail().catch(() => {}));
    return fresh;
  } catch {
    return null;
  }
}
