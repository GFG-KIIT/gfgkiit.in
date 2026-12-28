import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, ButtonLink, ConfirmButton, DashSelect, DashText, InlineAction, Note, PageHead, Pairs, Panel, Split, Status, SubmitButton, showWhen } from "@/components/dash";
import styles from "@/components/dash-messages/messages.module.css";
import { isTakedown, replyLink, stateLabel, topicLabel, type MessageState } from "@/components/dash-messages/words";
import { isId } from "@/components/dash-people/words";
import { notesSeen } from "@/lib/notes";
import { asMe, requireRoom } from "@/lib/session";
import { deleteMessage, finishMessage, giveMessage, reopenMessage, saveNote, takeMessage } from "../actions";

export const metadata = { title: "Message" };
type Row = { id: string; topic: string; name: string; email: string; extraLabel: string | null; extra: string | null; body: string; state: MessageState; ownerId: string | null; owner: string | null; notes: string | null; createdAt: Date };

export default async function MessagePage({ params }: PageProps<"/dashboard/messages/[id]">) {
  const { id } = await params;
  const me = await requireRoom("messages", `/dashboard/messages/${isId(id) ? id : ""}`);
  if (!isId(id)) notFound();
  const { m, team } = await asMe(async (tx) => {
    const [m] = await tx<Row[]>`
      select m.id, m.topic, m.name, m.email, m.extra_label as "extraLabel", m.extra, m.body, m.state, m.owner_id as "ownerId", o.name as owner, m.notes, m.created_at as "createdAt"
      from messages m left join people o on o.id = m.owner_id where m.id = ${id}`;
    return { m, team: await tx<{ value: string; label: string }[]>`select id as value, name as label from people where status = 'approved' and access >= 'core' order by name` };
  });
  if (!m) notFound();
  const mine = m.ownerId === me.personId, done = m.state === "done";

  return (
    <>
      <PageHead back={{ href: `/dashboard/messages${m.state === "new" ? "" : `?show=${m.state}`}`, label: "messages" }} title={m.name} line={`${topicLabel(m.topic)}, ${showWhen(m.createdAt)}`} />
      {isTakedown(m.topic) && !done && <Note tone="bad">They want a photo gone. Hide it in <Link href="/dashboard/photos" className="underline underline-offset-4">Photos</Link> first, then write back.</Note>}
      <Split side={
        <>
          <Panel title="Who has it" actions={<Status tone={done ? "good" : m.state === "new" ? "waiting" : "plain"}>{stateLabel[m.state]}</Status>}>
            <p>{mine ? "You have it." : m.owner ? `${m.owner} has it.` : "Nobody yet."}</p>
            {!mine && !done && <div><InlineAction small={false} action={takeMessage} fields={{ id, had: m.ownerId ?? "" }} sending="Taking it">{m.owner ? "Take it over" : "I'll take it"}</InlineAction></div>}
            {!done && team.some((p) => p.value !== m.ownerId && p.value !== me.personId) && (
              <ActionForm action={giveMessage} buttons={<SubmitButton look="clear" sending="Giving">Give it to them</SubmitButton>} fields={{ id }}>
                <DashSelect label="Or give it to" name="owner" options={team.filter((p) => p.value !== m.ownerId && p.value !== me.personId)} pick="Someone on the core team" hint="The site doesn't tell them, so let them know." />
              </ActionForm>
            )}
          </Panel>
          <Panel title="Private note" line="Only the core team sees this.">
            <ActionForm action={saveNote} buttons={<SubmitButton look="clear">Save the note</SubmitButton>} fields={{ id }} seen={notesSeen(m.notes)} defaults={{ notes: m.notes }}>
              <DashText label="Note" name="notes" rows={4} maxLength={2000} optional />
            </ActionForm>
          </Panel>
          <div><ConfirmButton small action={deleteMessage} fields={{ id }} sending="Deleting" label="Delete this message" title={`Delete the message from ${m.name}?`} what="It goes for everyone on the core team, along with the note and any mail about it still waiting to leave. This can't be undone." confirm="Delete the message" keep="Keep it" /></div>
        </>
      }>
        <Panel>
          <p className={styles.words}>{m.body}</p>
          <Pairs items={[...(m.extra ? [{ label: m.extraLabel ?? "Also", value: m.extra }] : []), { label: "Email", value: m.email }]} />
          <div className={styles.row}>
            <ButtonLink href={replyLink(m.email, m.name, m.topic)} prefetch={false} look={done ? "clear" : "solid"}>Reply by email</ButtonLink>
            {done
              ? <InlineAction small={false} action={reopenMessage} fields={{ id }}>Open it again</InlineAction>
              : <InlineAction small={false} action={finishMessage} fields={{ id }}>Mark done</InlineAction>}
          </div>
          <p className={styles.hint}>Reply opens your own mail app with the address and subject filled in. The site can&apos;t see whether you sent it, so mark it done yourself.</p>
        </Panel>
      </Split>
    </>
  );
}
