import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, ButtonLink, ConfirmButton, DashField, DashSelect, DashText, PageHead, Panel, Split, Status, SubmitButton, showDay } from "@/components/dash";
import { MeetingFields } from "@/components/dash-meetings/MeetingFields";
import { Attached, MinutesFile } from "@/components/dash-meetings/MinutesFile";
import { WhoCame, type Person } from "@/components/dash-meetings/WhoCame";
import styles from "@/components/dash-meetings/meeting.module.css";
import { callLink, lengthWords, minuteParts, minutesText, modeLabel, noteLines, whenWords, type Minutes, type Mode } from "@/components/dash-meetings/words";
import { owners } from "@/components/dash-tasks/people";
import { domainsFor, forWhom, isId } from "@/components/dash-tasks/shared";
import bits from "@/components/dash-tasks/bits.module.css";
import { forChapter } from "@/lib/access";
import { notesSeen } from "@/lib/notes";
import { asMe, requireRoom } from "@/lib/session";
import { addTask } from "../../tasks/actions";
import { editMeeting, hideMinutes, removeMeeting, saveMinutes } from "../actions";

export const metadata = { title: "Meeting" };
type Meeting = Minutes & {
  title: string; domain: string | null; at: Date; days: number; long: number; mode: Mode; place: string | null; link: string | null; agenda: string | null;
  /** May change the meeting itself. */ runs: boolean; /** May write its minutes and tick who came. */ writes: boolean; ticking: boolean; started: boolean; over: boolean;
  fileName: string | null; fileSize: number | null; written: boolean; publishedAt: Date | null; changedAt: Date | null; writer: string | null;
};
type Row = { id: string; name: string; domain: string | null; came: boolean };

export default async function MeetingPage({ params }: PageProps<"/dashboard/meetings/[id]">) {
  const { id } = await params;
  const me = await requireRoom("meetings", `/dashboard/meetings/${id}`);
  if (!isId(id)) notFound();
  const everyone = forChapter(me), domains = domainsFor(me);
  const found = await asMe(async (tx) => {
    const [meeting] = await tx<Meeting[]>`
      select m.title, m.domain, m.starts_at as at, m.long, m.mode, m.place, m.link, m.agenda, app.tends(m.domain) as runs, app.writes_minutes(m.id) as writes,
        m.starts_at < now() + interval '3 hours' as ticking, m.starts_at <= now() as started, m.starts_at + make_interval(mins => m.long) < now() as over,
        (m.starts_at at time zone 'Asia/Kolkata')::date - (now() at time zone 'Asia/Kolkata')::date as days,
        n.discussed, n.decided, n.next_steps as next, n.file_name as "fileName", n.file_size as "fileSize", n.meeting_id is not null as written, n.published_at as "publishedAt", n.changed_at as "changedAt", w.name as writer
      from meetings m left join minutes n on n.meeting_id = m.id left join people w on w.id = n.written_by where m.id = ${id}`;
    if (!meeting) return null;
    // Whoever was ticked stays on the list, even if they've changed domain since.
    const people = await tx<Row[]>`
      select p.id, p.name, p.domain, w.person_id is not null as came from people p left join meeting_people w on w.person_id = p.id and w.meeting_id = ${id}
      where w.person_id is not null ${meeting.writes ? tx`or (p.status = 'approved' and ${meeting.domain ? tx`p.domain = ${meeting.domain}` : tx`p.access >= 'member'`})` : tx``}
      order by p.name, p.id`;
    const lines = meeting.runs ? noteLines(meeting.next ?? "") : [];
    const made = meeting.runs ? await tx<{ id: string; title: string; line: string | null }[]>`select id, title, meeting_line as line from tasks where meeting_id = ${id} order by created_at` : [];
    const holders = lines.length ? await owners(tx, { domains: !meeting.domain ? null : [meeting.domain], first: meeting.domain }) : [];
    return { meeting, people, lines, made: new Map(made.map((t) => [t.line, t.id])), earlier: made.filter((t) => !t.line || !lines.includes(t.line)), holders };
  });
  if (!found) notFound();
  const { meeting: m, people, lines, made, earlier, holders } = found;
  const link = callLink(m.link), came = people.filter((p) => p.came), agenda = noteLines(m.agenda ?? "");
  const from = `From the meeting "${m.title}", ${showDay(m.at)}.`;
  const person = (p: Row): Person => ({ id: p.id, name: p.name, from: m.domain ? undefined : p.domain ? forWhom(p.domain) : undefined });
  const parts = minuteParts.filter((p) => m[p.name]), file = m.fileName && m.fileSize ? { name: m.fileName, size: m.fileSize } : null;

  return (
    <>
      <PageHead
        back={{ href: "/dashboard/meetings", label: "meetings" }}
        title={m.title}
        line={<>{whenWords(m.days, m.at)}, {lengthWords(m.long)}. {modeLabel(m.mode)}{m.place && `, ${m.place}`}. {m.domain ? `For ${forWhom(m.domain)}.` : "For everyone."}{m.mode !== "offline" && !link && !m.over && " The link to the call isn't here yet."}</>}
        actions={<>
          {link && !m.over && <ButtonLink href={link.href} target="_blank" rel="noopener noreferrer">Join at {link.host}</ButtonLink>}
          {!m.over && <ButtonLink look="clear" href={`/dashboard/meetings/${id}/calendar`} prefetch={false} download>Add to calendar</ButtonLink>}
          {m.writes && m.ticking && <ButtonLink look="clear" href="#came" className={bits.jump}>Tick who came</ButtonLink>}
        </>}
      />
      <Split side={
        <div id="came"><Panel title="Who came">
          {m.writes && m.ticking
            ? people.length ? <WhoCame meeting={id} people={people.map(person)} came={came.map((p) => p.id)} /> : <p className={bits.quiet}>Nobody is approved in this domain yet. Approve people first, and they show up here to tick.</p>
            : came.length
              ? <ul>{came.map((p) => <li key={p.id}>{p.name}</li>)}</ul>
              : <p className={bits.quiet}>{m.writes ? "The list to tick opens three hours before it starts." : m.ticking ? "Nobody has been ticked yet." : "It gets ticked off at the meeting."}</p>}
        </Panel></div>
      }>
        <Panel title="Agenda">
          {agenda.length ? <ol className={styles.agenda}>{agenda.map((line) => <li key={line}>{line}</li>)}</ol> : <p className={bits.quiet}>{m.runs ? "None yet. Add one under Change the details." : "None yet."}</p>}
        </Panel>
        {m.writes && m.started ? (
          <Panel title="Minutes" line={m.publishedAt ? `In the history since ${showDay(m.publishedAt)}. Everyone it was for can read them.` : "What people who couldn't come need to know. A draft stays with whoever runs this meeting until you add it to the history."} actions={m.publishedAt ? <ConfirmButton action={hideMinutes} fields={{ id }} small look="quiet" bad={false} label="Take them out of the history" title="Take the minutes out of the history?" what="Members can't read them until you add them again. Nothing you wrote is lost." confirm="Take them out" keep="Leave them" /> : m.written && <Status tone="waiting">Draft</Status>}>
            <ActionForm key={`${m.publishedAt ? "history" : "draft"}${m.fileName}${m.fileSize}`} aloud action={saveMinutes} fields={{ id }} seen={notesSeen(m.written ? minutesText(m) : null)} defaults={{ discussed: m.discussed, decided: m.decided, next: m.next }} buttons={m.publishedAt
              ? <SubmitButton name="then" value="keep">Save the changes</SubmitButton>
              : <><SubmitButton name="then" value="publish">Add to the history</SubmitButton><SubmitButton name="then" value="draft" look="clear">Save a draft</SubmitButton></>}>
              <DashText label="What was talked about" name="discussed" optional rows={6} maxLength={10000} />
              <DashText label="What was decided" name="decided" optional rows={4} maxLength={5000} />
              <DashText label="What happens next" name="next" optional rows={4} maxLength={5000} hint="One point per line. After saving, any line can become a task." />
              <MinutesFile meeting={id} now={file} />
            </ActionForm>
          </Panel>
        ) : m.started && (
          <Panel title="Minutes">
            {parts.length || file ? (
              <div className={styles.minutes}>
                {parts.map((p) => <section key={p.name}><h3>{p.title}</h3><p>{m[p.name]}</p></section>)}
                {file && <Attached meeting={id} {...file} />}
                {m.changedAt && <footer>{m.writer ? `Written by ${m.writer}, ` : ""}{showDay(m.changedAt)}.</footer>}
              </div>
            ) : <p className={bits.quiet}>Not written yet. They show up here once they&apos;re in the history.</p>}
          </Panel>
        )}
        {lines.length + earlier.length > 0 && (
          <Panel title="Turn a next step into a task">
            <ul className={bits.lines}>
              {lines.map((line) => {
                const task = made.get(line);
                return (
                  <li key={line}>
                    <span>{line}</span>
                    {task ? <Link href={`/dashboard/tasks/${task}`}>See the task</Link> : (
                      <ConfirmButton action={addTask} fields={{ meeting: id, line, domain: m.domain ?? "", details: line.length > 140 ? `${line}\n\n${from}` : from }} small bad={false} about={line} label="Make a task" title="Make this a task?" what={`It goes on the list for ${m.domain ? forWhom(m.domain) : "everyone"}.`} confirm="Add the task" keep="Not now" sending="Adding">
                        <DashField label="What needs doing" name="title" defaultValue={line.slice(0, 140).trim()} maxLength={140} />
                        <DashSelect label="Who has it" name="owner" optional pick="Nobody yet" options={holders} />
                        <DashField label="Due" name="due" type="date" optional />
                      </ConfirmButton>
                    )}
                  </li>
                );
              })}
              {earlier.map((t) => <li key={t.id}><span>Made earlier: {t.title}</span><Link href={`/dashboard/tasks/${t.id}`}>See the task</Link></li>)}
            </ul>
          </Panel>
        )}
        {m.runs && (
          <details className={bits.fold}>
            <summary>Change the details</summary>
            <Panel title="Details" actions={<ConfirmButton action={removeMeeting} fields={{ id }} small look="quiet" label="Delete the meeting" title={`Delete "${m.title}"?`} what="The agenda, the minutes, their file and the list of who came go with it, for everyone. Tasks made from it stay. This can't be undone." confirm="Delete the meeting" keep="Keep it" />}>
              <ActionForm action={editMeeting} fields={{ id }} submit="Save the details" defaults={{ title: m.title, domain: m.domain, at: m.at.toISOString(), long: m.long, place: m.place, link: m.link, agenda: m.agenda }}>
                <MeetingFields domains={domains} everyone={everyone} mode={m.mode} />
              </ActionForm>
            </Panel>
          </details>
        )}
      </Split>
    </>
  );
}
