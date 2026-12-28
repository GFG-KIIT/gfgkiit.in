import { notFound } from "next/navigation";
import { ActionForm, Avatar, ButtonLink, ConfirmButton, DashText, InlineAction, Note, oneParam, PageHead, Pairs, Panel, showDay, showWhen, Split, SubmitButton } from "@/components/dash";
import { canDecide, domainFrom, findDrive, nextUnread, readApplication } from "@/components/dash-recruitment/data";
import { Answer, base, DecisionStatus, nameOf, scoreLine, StageStatus } from "@/components/dash-recruitment/parts";
import s from "@/components/dash-recruitment/recruitment.module.css";
import { ScorePick } from "@/components/dash-recruitment/ScorePick";
import { isId, nameOfDomain } from "@/components/join/words";
import { wired } from "@/lib/env";
import { asMe, requireRoom } from "@/lib/session";
import { decide, invite, score } from "../../../actions";

export const metadata = { title: "Application" };

export default async function ReadPage({ params, searchParams }: PageProps<"/dashboard/recruitment/[drive]/read/[application]">) {
  const { drive: slug, application } = await params;
  await requireRoom("recruitment", `/dashboard/recruitment/${slug}/read/${application}`);
  if (!isId(application)) notFound();
  const drive = await findDrive(slug);
  const domain = domainFrom(drive, oneParam((await searchParams).domain));
  const a = await readApplication(drive.id, application);
  if (!a) notFound();
  // Once the results are out there is nothing left to score, so nothing to go on to.
  const next = drive.state === "released" ? null : await asMe((tx) => nextUnread(tx, drive.id, domain, a.id));
  const at = base(drive), name = nameOf(a), keep = domain ? `?domain=${domain}` : "";
  const live = a.stage !== "withdrawn" && drive.state !== "released";
  const known = new Set(drive.questions.map((q) => q.id));
  const orphans = Object.entries(a.answers).filter(([id, answer]) => !known.has(id) && answer);

  return (
    <>
      <PageHead
        back={{ href: `${at}${keep}`, label: "the list" }}
        title={<span className={s.who}><Avatar name={name} src={a.avatar} size={44} />{name}</span>}
        line={<span className={s.line}>{nameOfDomain(a.domain)}{a.year ? `, year ${a.year}` : ""}, sent {showDay(a.sentAt)} <StageStatus stage={a.stage} startsAt={a.startsAt} /></span>}
        actions={next && <ButtonLink look="clear" href={`${at}/read/${next.id}${keep}`}>{a.mine === null && live ? "Skip to the next" : "Read the next one"}</ButtonLink>}
      />
      <Split side={<>
        {live ? (
          <Panel>
            <ActionForm
              key={a.id}
              action={score}
              fields={{ id: a.id, domain }}
              defaults={{ note: a.note }}
              buttons={<>
                {next && <SubmitButton name="then" value="next">Save and read the next</SubmitButton>}
                <SubmitButton look={next ? "clear" : "solid"}>{a.mine === null ? "Save my score" : "Change my score"}</SubmitButton>
              </>}
            >
              <ScorePick start={a.mine} />
              <DashText label="Note" name="note" rows={3} maxLength={1000} optional hint="For the others who read this. The applicant never sees it." />
            </ActionForm>
            {next && <p>{next.left} more to read after this.</p>}
          </Panel>
        ) : <Note>{a.stage === "withdrawn" ? "They withdrew, so there’s nothing left to do here." : "The results are out, so scores and decisions are fixed."}</Note>}
        <Panel title="Other scores" line={!live || a.given === 0 || a.average !== null ? undefined : scoreLine(a)}>
          {a.mine === null ? <p>{live ? (a.given ? "Give yours first, so theirs doesn’t colour it." : "Nobody has scored this one yet.") : a.given ? "You didn’t give one, so the others’ stay hidden." : "Nobody scored this one."}</p>
            : a.others.length ? (
              <>
                <p><strong>{a.average}</strong> on average, from {a.given}</p>
                <ul className={s.others}>{a.others.map((o, i) => <li key={i}><strong>{o.score}</strong> from {o.who ?? "someone on the team"}{o.note && <p>{o.note}</p>}</li>)}</ul>
              </>
            ) : <p>Only you so far.</p>}
        </Panel>
        {live && a.stage === "applied" && (
          <Panel title="Interview">
            <p>{wired.mailsPeople() ? "They get a mail and pick a time themselves." : "They pick a time themselves. The site doesn’t mail them, so ask them to look at their page on /join."}</p>
            <div>
              <ConfirmButton action={invite} fields={{ id: a.id }} bad={false} look="clear" label="Invite to interview" title={`Invite ${name}?`} what={`${wired.mailsPeople() ? "They get a mail now, and their" : "The site doesn’t mail them, so tell them yourself. Their"} page lets them pick one of the free times. Their answers can’t change after this. You can’t take the invitation back.`} confirm="Send the invitation" sending="Inviting" />
            </div>
          </Panel>
        )}
        {a.stage === "interview" && (
          <Panel title="Interview">
            {a.startsAt ? <Pairs items={[{ label: "When", value: showWhen(a.startsAt) }, { label: "Where", value: a.place }]} /> : <p>Invited, but hasn’t picked a time.</p>}
          </Panel>
        )}
        {a.stage !== "withdrawn" && (
          <Panel title="Decision" actions={<DecisionStatus decision={a.decision} />}>
            {live && (canDecide(drive) ? (
              <div className={s.pick}>
                {a.decision !== "yes" && <InlineAction action={decide} fields={{ id: a.id, decision: "yes" }} about={name}>Say yes</InlineAction>}
                {a.decision !== "no" && <InlineAction action={decide} fields={{ id: a.id, decision: "no" }} about={name}>Say no</InlineAction>}
                {a.decision !== "undecided" && <InlineAction action={decide} fields={{ id: a.id, decision: "undecided" }} about={name} look="quiet">Undo</InlineAction>}
              </div>
            ) : <p>You can decide once the drive closes. Until then people can still change their domain.</p>)}
          </Panel>
        )}
        {a.email && <Panel title="Contact"><p><a className="break-all underline underline-offset-4" href={`mailto:${a.email}`}>{a.email}</a></p><p>Only the president and vice president see this address.</p></Panel>}
      </>}>
        <Panel>
          {drive.questions.length + orphans.length === 0 ? <p>This drive asks no questions.</p> : (
            <dl className={s.answers}>
              {drive.questions.map((q) => (
                <div key={q.id}>
                  <dt>{q.label}</dt>
                  <dd data-empty={a.answers[q.id] ? undefined : ""}>{a.answers[q.id] ? <Answer>{a.answers[q.id]}</Answer> : "No answer"}</dd>
                </div>
              ))}
              {orphans.map(([id, answer]) => (
                <div key={id}>
                  <dt>A question that has since been removed</dt>
                  <dd><Answer>{answer}</Answer></dd>
                </div>
              ))}
            </dl>
          )}
        </Panel>
      </Split>
    </>
  );
}
