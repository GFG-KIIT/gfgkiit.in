import { ButtonLink, DataTable, Empty, FilterSelect, LinkTabs, Note, PageHead, Pager, SearchBox, Status, Toolbar, oneParam, pageParam, showWhen } from "@/components/dash";
import styles from "@/components/dash-messages/messages.module.css";
import { isTakedown, topicLabel, type MessageState } from "@/components/dash-messages/words";
import { PastEnd } from "@/components/dash-people/PastEnd";
import { wired } from "@/lib/env";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Messages" };
const PER = 25;
type Row = { id: string; topic: string; name: string; start: string; owner: string | null; createdAt: Date; total: number };
type Topic = { topic: string; new: number; open: number; done: number };

export default async function MessagesPage({ searchParams }: PageProps<"/dashboard/messages">) {
  const me = await requireRoom("messages");
  const params = await searchParams;
  const q = oneParam(params.q), topic = oneParam(params.topic), page = pageParam(params.page), show = oneParam(params.show);
  const state: MessageState = show === "open" || show === "done" ? show : "new";
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const { rows, topics } = await asMe(async (tx) => ({
    rows: await tx<Row[]>`
      select m.id, m.topic, m.name, left(m.body, 180) as start, case when m.owner_id = ${me.personId} then 'You' else o.name end as owner, m.created_at as "createdAt", count(*) over ()::int as total
      from messages m left join people o on o.id = m.owner_id
      where m.state = ${state} ${topic ? tx`and m.topic = ${topic}` : tx``} and (m.name ilike ${like} or m.body ilike ${like} or m.email ilike ${like})
      order by ${state === "done" ? tx`m.created_at desc` : tx`(m.topic ~* 'photo|take-?down') desc, m.created_at`}, m.id
      limit ${PER} offset ${(page - 1) * PER}`,
    topics: await tx<Topic[]>`select topic, count(*) filter (where state = 'new')::int as new, count(*) filter (where state = 'open')::int as open, count(*) filter (where state = 'done')::int as done from messages group by topic order by topic`,
  }));
  const count = (s: MessageState) => topics.reduce((n, t) => n + (topic && t.topic !== topic ? 0 : t[s]), 0);
  const clear = `/dashboard/messages${state === "new" ? "" : `?show=${state}`}`;
  const urgent = topics.filter((t) => isTakedown(t.topic)).reduce((n, t) => n + t.new + t.open, 0);

  return (
    <>
      <PageHead title="Messages" line={state === "done" ? "What people wrote from the contact page." : "What people wrote from the contact page, longest wait first."} />
      {urgent > 0 && <Note tone="bad">{urgent === 1 ? "Someone is waiting for a photo to come down." : `${urgent} people are waiting for a photo to come down.`} Do {urgent === 1 ? "that" : "those"} first.</Note>}
      {!wired.mail() && <Note>Mail isn&apos;t set up, so messages only arrive here. Nobody gets told when a new one comes in.</Note>}
      <Toolbar end={topics.length > 0 && <ButtonLink look="quiet" small prefetch={false} download href="/dashboard/downloads/messages.csv">Download all</ButtonLink>}>
        <LinkTabs label="Which messages" param="show" items={[{ value: "", label: "New", count: count("new") }, { value: "open", label: "Open", count: count("open") }, { value: "done", label: "Done", count: count("done") }]} />
        <SearchBox label="Search messages" />
        {topics.length > 1 && <FilterSelect label="Topic" param="topic" all="All topics" options={topics.map((t) => ({ value: t.topic, label: topicLabel(t.topic) }))} />}
      </Toolbar>
      <DataTable
        caption="Messages"
        rows={rows}
        rowKey={(m) => m.id}
        href={(m) => `/dashboard/messages/${m.id}`}
        columns={[
          { head: "From", cell: (m) => m.name, width: "20%" },
          { head: "About", cell: (m) => isTakedown(m.topic) ? <Status tone="bad">{topicLabel(m.topic)}</Status> : topicLabel(m.topic), width: "17%" },
          { head: "Message", cell: (m) => <span className={styles.snippet}>{m.start}</span>, loose: true },
          ...(state === "new" ? [] : [{ head: "With", cell: (m: Row) => m.owner ?? "Nobody" }]),
          { head: "Came", cell: (m) => showWhen(m.createdAt), width: "19%" },
        ]}
        empty={page > 1 ? <PastEnd href={clear} /> : q || topic
          ? <Empty title="No messages match that" action={<ButtonLink look="clear" href={clear}>Clear the filters</ButtonLink>}>Try fewer letters, or look under another tab.</Empty>
          : <Empty title={{ new: "Nothing new", open: "Nobody is working on a message", done: "Nothing finished yet" }[state]}>{{ new: "Messages from the contact page land here. When someone takes one, it moves to Open.", open: "Take a new message, or give it to someone, and it moves here.", done: "Mark a message done once it has an answer, and it moves here." }[state]}</Empty>}
      />
      <Pager total={rows[0]?.total ?? 0} per={PER} />
    </>
  );
}
