import { Avatar, ButtonLink, ConfirmButton, DataTable, Empty, InlineAction, Status } from "@/components/dash";
import styles from "@/components/dash-content/content.module.css";
import { ContentHead } from "@/components/dash-content/ContentHead";
import { MoveButtons } from "@/components/dash-content/MoveButtons";
import { asMe, requireRoom } from "@/lib/session";
import { deleteAlumnus, showAlumnus } from "./actions";

export const metadata = { title: "Alumni" };
type Row = { id: string; name: string; avatar: string | null; batch: number; now: string; consent: boolean; published: boolean };

export default async function AlumniPage() {
  await requireRoom("content");
  const rows = await asMe((tx) => tx<Row[]>`select id, name, avatar, batch, now_role as now, consent, published from alumni order by sort, name, id`);
  const add = <ButtonLink href="/dashboard/content/alumni/new">Add someone</ButtonLink>;
  return (
    <>
      <ContentHead line="Alumni medals on the home page, in this order. Only people who said yes." actions={rows.length > 0 && add} />
      <DataTable
        caption="Alumni"
        rows={rows}
        rowKey={(a) => a.id}
        href={(a) => `/dashboard/content/alumni/${a.id}`}
        columns={[
          { head: "Name", cell: (a) => <span className={styles.name}><Avatar name={a.name} src={a.avatar} />{a.name}</span> },
          { head: "Class of", cell: (a) => a.batch },
          { head: "Now", cell: (a) => a.now, loose: true },
          { head: "State", cell: (a) => (a.published ? <Status tone="good">On the site</Status> : a.consent ? <Status>Off the site</Status> : <Status tone="waiting">Waiting for their yes</Status>), phone: "beside" },
        ]}
        actions={(a) => (
          <>
            <MoveButtons list="alumni" id={a.id} name={a.name} first={a === rows[0]} last={a === rows[rows.length - 1]} />
            {a.consent && <InlineAction action={showAlumnus} fields={{ id: a.id, show: a.published ? "no" : "yes" }} about={a.name}>{a.published ? "Take off" : "Put on the site"}</InlineAction>}
            <ConfirmButton action={deleteAlumnus} fields={{ id: a.id }} small about={a.name} label="Delete" title={`Delete ${a.name}?`} what="Their entry and photo are removed for good. This can't be undone." confirm="Delete the entry" keep="Keep it" />
          </>
        )}
        empty={<Empty title="No alumni yet" action={add}>Until the first real person is on the site, the home page shows made-up ones with a note that says so. Ask someone who graduated if they&apos;d like to be first.</Empty>}
      />
    </>
  );
}
