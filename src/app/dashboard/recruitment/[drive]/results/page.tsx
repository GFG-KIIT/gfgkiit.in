import { ButtonLink, ConfirmButton, DataTable, Empty, InlineAction, LinkTabs, Note, oneParam, Panel } from "@/components/dash";
import { type Applicant, canDecide, domainFrom, everyone, findDrive, fingerprint } from "@/components/dash-recruitment/data";
import { base, DecisionStatus, DomainFilter, DriveHead, nameOf, notTheirs, scoreLine } from "@/components/dash-recruitment/parts";
import s from "@/components/dash-recruitment/recruitment.module.css";
import { nameOfDomain } from "@/components/join/words";
import { isTop } from "@/lib/access";
import { wired } from "@/lib/env";
import { asMe, requireRoom } from "@/lib/session";
import { decide, moveDrive, release } from "../../actions";

export const metadata = { title: "Results" };
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;
const get = (n: number, answer: string) => `${n === 1 ? "1 gets" : n ? `${n} get` : "Nobody gets"} a ${answer}`;

export default async function ResultsPage({ params, searchParams }: PageProps<"/dashboard/recruitment/[drive]/results">) {
  const { drive: slug } = await params;
  const me = await requireRoom("recruitment", `/dashboard/recruitment/${slug}/results`);
  const drive = await findDrive(slug);
  const search = await searchParams;
  const top = isTop(me.access), at = base(drive), domain = domainFrom(drive, oneParam(search.domain));
  if (drive.state === "draft" || notTheirs(drive, me)) return <><DriveHead drive={drive} me={me} /><Empty title="Nothing to decide">{drive.state === "draft" ? "The drive hasn’t opened yet." : "Your domain isn’t in this drive."}</Empty></>;

  // The fingerprint first: if something changes in between, releasing refuses instead of sending a list nobody read.
  const seen = await asMe((tx) => fingerprint(tx, drive.id));
  const all = await everyone(drive.id);
  const by = { yes: all.filter((a) => a.decision === "yes"), no: all.filter((a) => a.decision === "no"), undecided: all.filter((a) => a.decision === "undecided") };
  const deciding = canDecide(drive), released = drive.state === "released";
  // Your own application is never listed for you, but the database won't release while it's undecided.
  const own = top && deciding && (await asMe((tx) => tx<{ own: boolean }[]>`select app.own_undecided(${drive.id}) as own`))[0].own;
  const mineHere = top && (await asMe((tx) => tx<{ mine: boolean }[]>`select exists (select from applications where drive_id = ${drive.id} and person_id = app.me() and stage <> 'withdrawn') as mine`))[0].mine;
  // Once the results are out nobody is undecided, so it opens on everyone.
  const show = (["yes", "no", "all"] as const).find((x) => x === oneParam(search.show)) ?? (released ? "all" : "undecided");
  const inDomain = all.filter((a) => !domain || a.domain === domain);
  const rows = inDomain.filter((a) => show === "all" || a.decision === show);
  const perDomain = drive.domains.map((d) => ({ domain: d, of: all.filter((a) => a.domain === d) })).filter((d) => d.of.length);
  const n = (list: Applicant[], decision: Applicant["decision"]) => list.filter((a) => a.decision === decision).length;

  return (
    <>
      <DriveHead drive={drive} me={me} />
      {!deciding && !released && <Note>You can decide once the drive closes. Until then people can still change their answers and their domain.</Note>}
      {!all.length ? <Empty title={mineHere ? "Nobody here but you" : "Nobody to decide on"}>{mineHere ? "You’re the only one who applied, and your own application isn’t listed for you." : "Nobody has applied yet, or everyone withdrew."}</Empty> : (
        <>
          {top && (
            <DataTable
              caption="Decisions in each domain"
              rows={perDomain}
              rowKey={(d) => d.domain}
              href={(d) => `${at}/results?domain=${d.domain}${released ? "" : "&show=all"}`}
              columns={[
                { head: "Domain", cell: (d) => nameOfDomain(d.domain) },
                { head: "Applied", cell: (d) => d.of.length, align: "end" },
                { head: "Yes", cell: (d) => n(d.of, "yes"), align: "end" },
                { head: "No", cell: (d) => n(d.of, "no"), align: "end" },
                { head: "Undecided", cell: (d) => n(d.of, "undecided"), align: "end" },
              ]}
              empty={null}
            />
          )}
          <div className={s.bar}>
            <LinkTabs label="Which decisions" param="show" items={[
              released ? { value: "", label: "All", count: inDomain.length } : { value: "", label: "Undecided", count: n(inDomain, "undecided") },
              { value: "yes", label: "Yes", count: n(inDomain, "yes") },
              { value: "no", label: "No", count: n(inDomain, "no") }, ...(released ? [] : [{ value: "all", label: "All", count: inDomain.length }]),
            ]} />
            <DomainFilter drive={drive} me={me} />
          </div>
          <DataTable
            caption="Decisions"
            rows={rows}
            rowKey={(a) => a.id}
            href={(a) => `${at}/read/${a.id}`}
            columns={[
              { head: "Name", cell: (a) => nameOf(a) },
              ...(top ? [{ head: "Domain", cell: (a: Applicant) => nameOfDomain(a.domain) }] : []),
              { head: "Average", cell: (a) => scoreLine(a) },
              { head: "Decision", cell: (a) => <DecisionStatus decision={a.decision} />, phone: "beside" },
            ]}
            actions={deciding ? (a) => (
              <>
                {a.decision !== "yes" && <InlineAction action={decide} fields={{ id: a.id, decision: "yes" }} about={nameOf(a)}>Yes</InlineAction>}
                {a.decision !== "no" && <InlineAction action={decide} fields={{ id: a.id, decision: "no" }} about={nameOf(a)}>No</InlineAction>}
                {a.decision !== "undecided" && <InlineAction action={decide} fields={{ id: a.id, decision: "undecided" }} look="quiet" about={nameOf(a)}>Undo</InlineAction>}
              </>
            ) : undefined}
            empty={<Empty title={show === "undecided" ? "Everyone here has a decision" : "Nobody here"}>{show === "undecided" ? top ? "Check the lists below before anything goes out." : "The president or vice president releases the results for every domain together." : "Pick another tab."}</Empty>}
          />
        </>
      )}
      {top && !released && (all.length > 0 || mineHere) && deciding && (
        <Panel title="Tell everyone" line="All domains at once, so everyone hears on the same day.">
          {by.undecided.length > 0 || own ? (
            <>
              {by.undecided.length > 0 && (
                <>
                  <p>{people(by.undecided.length)} still {by.undecided.length === 1 ? "has" : "have"} no decision, so nothing can go out yet:</p>
                  <div className={s.names}>{by.undecided.map((a) => <a key={a.id} href={`${at}/read/${a.id}`}>{nameOf(a)}, {nameOfDomain(a.domain)}</a>)}</div>
                </>
              )}
              {own && <Note>Your own application has no decision yet, so nothing can go out. You can’t decide that one yourself. The lead of the domain you applied to can, and so can {me.access === "president" ? "the vice president or another president" : "the president"}.</Note>}
            </>
          ) : (
            <>
              <div className={s.mails}>
                <Mail title={`${people(by.yes.length)} hear${by.yes.length === 1 ? "s" : ""} yes`} what="They become members of the domain and show up on the members wall." list={by.yes} />
                <Mail title={`${people(by.no.length)} hear${by.no.length === 1 ? "s" : ""} no`} what="They’re thanked, and told they can apply to the next drive." list={by.no} />
              </div>
              <Note>{wired.mailsPeople() ? "Each of them gets one mail, and the same answer on their own page." : "Everyone sees their answer on their own page. The site doesn’t mail them, so tell them to look there."} If you applied yourself, you aren’t in these lists. Somebody else decided that one.</Note>
              {drive.state === "open" ? (
                <div><InlineAction action={moveDrive} fields={{ id: drive.id, to: "closed" }} small={false} look="solid">Close applications first</InlineAction></div>
              ) : (
                <div>
                  <ConfirmButton
                    action={release}
                    fields={{ id: drive.id, seen }}
                    look="solid"
                    bad={false}
                    label="Release the results"
                    title={all.length ? `Tell ${people(all.length)} now?` : "Release your own result now?"}
                    what={`${get(by.yes.length, "yes")}${by.yes.length ? ` and ${by.yes.length === 1 ? "joins" : "join"} their domain` : ""}. ${get(by.no.length, "no")}. ${wired.mailsPeople() ? "The mails leave straight away." : "Their pages change straight away."} This can’t be undone, and no decision can change afterwards.`}
                    confirm="Release the results"
                    keep="Not yet"
                    sending="Releasing"
                  />
                </div>
              )}
            </>
          )}
        </Panel>
      )}
      {released && top && <div><ButtonLink look="clear" href="/dashboard/people">See the new members</ButtonLink></div>}
    </>
  );
}

function Mail({ title, what, list }: { title: string; what: string; list: Applicant[] }) {
  return (
    <div>
      <h3>{title}</h3>
      <p>{what}</p>
      <ul>{list.map((a) => <li key={a.id}>{nameOf(a)} <small>{nameOfDomain(a.domain)}</small></li>)}</ul>
    </div>
  );
}
