import { redirect } from "next/navigation";
import { DataTable, Empty, PageHead, Status, showDay } from "@/components/dash";
import { healthOf, troubles, type Health } from "@/components/dash-domains/health";
import styles from "@/components/dash-domains/domains.module.css";
import { domainsFor, forWhom } from "@/components/dash-tasks/shared";
import { ADMIN, headsAdmins } from "@/lib/access";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Domains" };

export default async function DomainsPage() {
  const me = await requireRoom("domains");
  const mine = domainsFor(me).map((d) => d.value as string);
  if (mine.length === 1) redirect(`/dashboard/domains/${mine[0]}`);
  const { rows, admins } = await asMe(async (tx) => ({
    rows: mine.length ? await healthOf(tx, mine) : [],
    admins: await tx<{ domain: string; name: string }[]>`select a.domain, p.name from domain_admins a join people p on p.id = a.person_id order by a.created_at`,
  }));
  const look = rows.filter((h) => troubles(h).length);
  return (
    <>
      <PageHead title="Domains" line={!mine.length ? undefined : look.length === rows.length ? `All ${rows.length} could use a look.` : look.length ? `${look.length} of ${rows.length} could use a look. The rest are fine.` : `All ${rows.length} are fine.`} />
      <DataTable<Health>
        caption="How each domain is doing"
        rows={[...look, ...rows.filter((h) => !look.includes(h))]}
        rowKey={(h) => h.domain}
        href={(h) => `/dashboard/domains/${h.domain}`}
        columns={[
          { head: "Domain", cell: (h) => forWhom(h.domain), width: "24%" },
          { head: "How it's doing", cell: (h) => { const all = troubles(h); return all.length ? <div className={styles.troubles}><Status tone="waiting">Needs a look</Status><p>{all.map((t) => t.text).join(". ")}.</p></div> : <Status tone="good">Fine</Status>; }, width: "34%" },
          { head: "Admins", cell: (h) => admins.filter((a) => a.domain === h.domain).map((a) => a.name).join(", ") || (h.domain === ADMIN ? null : <span className={styles.quiet}>Nobody yet</span>) },
          { head: "Next meeting", cell: (h) => (h.nextMeeting ? showDay(h.nextMeeting) : <span className={styles.quiet}>None planned</span>) },
          { head: "Members", cell: (h) => h.members, align: "end" },
        ]}
        empty={<Empty title="No domain to look after yet">{me.domain === ADMIN ? "The Administration lead assigns you to one. It shows up here then." : headsAdmins(me) ? "There are no domains." : "This is for whoever runs a domain."}</Empty>}
      />
    </>
  );
}
