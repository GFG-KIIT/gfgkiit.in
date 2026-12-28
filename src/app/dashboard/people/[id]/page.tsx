import { notFound } from "next/navigation";
import { ActionForm, Avatar, ConfirmButton, DashField, DashSelect, FieldRow, InlineAction, Note, PageHead, Pairs, Panel, Split, Status, SubmitButton, showDay } from "@/components/dash";
import styles from "@/components/dash-people/people.module.css";
import { asSeen, decides, domainLabel, domainOptions, isId, justAnswered, levels, mayChange, mayUndo, yearLabel, yearOptions, type PersonStatus } from "@/components/dash-people/words";
import { accessName, atLeast, isTop, type Access } from "@/lib/access";
import { asMe, requireRoom } from "@/lib/session";
import { approvePeople, bringBack, declinePeople, letApply, markAlumni, putBack, removePhoto, saveDetails, setAccess } from "../actions";

export const metadata = { title: "Person" };
type Row = {
  id: string; name: string; domain: string | null; year: number | null; title: string; access: Access; status: PersonStatus; avatar: string | null; sort: number;
  linkedin: string | null; github: string | null; instagram: string | null; createdAt: Date; approvedAt: Date | null; approvedBy: string | null; email: string | null; signedIn: boolean | null; seen: string; justAnswered: boolean; mayApply: boolean; why: string | null; made: string | null; askedAt: Date | null;
};
const states: Record<PersonStatus, { label: string; tone: "plain" | "good" | "waiting" | "bad" }> = {
  new: { label: "Just an account", tone: "plain" },
  student: { label: "Just an account", tone: "plain" },
  waiting: { label: "Applied, not decided", tone: "waiting" },
  approved: { label: "Member", tone: "good" },
  declined: { label: "Declined", tone: "bad" },
  alumni: { label: "Alumni", tone: "plain" },
};
const link = (href: string | null) => href && <a href={href} target="_blank" rel="noreferrer">{href.replace(/^https:\/\/(www\.)?/, "")}</a>;

export default async function PersonPage({ params }: PageProps<"/dashboard/people/[id]">) {
  const { id } = await params;
  const me = await requireRoom("people", `/dashboard/people/${isId(id) ? id : ""}`);
  if (!isId(id)) notFound();
  const top = isTop(me.access);
  const [p] = await asMe((tx) => tx<Row[]>`
    select p.id, p.name, p.domain, p.year, p.role_title as title, p.access, p.status, p.avatar, p.sort, p.linkedin, p.github, p.instagram, p.created_at as "createdAt", p.approved_at as "approvedAt", a.name as "approvedBy", ${asSeen(tx)} as seen, p.may_apply as "mayApply", ${justAnswered(tx)} as "justAnswered", r.why, r.made, r.asked_at as "askedAt",
      ${top ? tx`v.email` : tx`null`} as email, ${top ? tx`v.user_id is not null` : tx`null::boolean`} as "signedIn"
    from people p left join people_private v on v.person_id = p.id left join people a on a.id = p.approved_by left join member_requests r on r.person_id = p.id where p.id = ${id}`);
  if (!p) notFound();

  const self = p.id === me.personId;
  const mine = mayChange(me, p);
  const answers = decides(me, p.domain);
  const approved = p.status === "approved";
  const state = states[p.status];
  /** Members need a domain. The core team and plain accounts can go without. */
  const bare = atLeast(p.access, "core") || p.status === "new" || p.status === "student" || p.status === "declined";
  const undecided = p.status !== "approved" && p.status !== "alumni";

  return (
    <>
      <PageHead back={{ href: `/dashboard/people${{ waiting: "", new: "?show=accounts", student: "?show=accounts", approved: atLeast(p.access, "lead") ? "?show=team" : "?show=members", alumni: "?show=alumni", declined: "?show=declined" }[p.status]}`, label: "people" }} title={p.name} />
      <Split sideFirst={undecided} side={
        <>
          <Panel>
            <div className={styles.card}>
              <Avatar name={p.name} src={p.avatar} size={72} />
              <div>
                <strong>{undecided ? "Not a member" : p.title}</strong>
                <p>{[domainLabel(p.domain), yearLabel(p.year)].filter(Boolean).join(", ") || "No domain yet"}</p>
              </div>
            </div>
            <Pairs items={[
              { label: "Where", value: <Status tone={state.tone}>{state.label}</Status> },
              { label: "Access", value: approved && accessName[p.access] },
              { label: "Email", value: p.email },
              { label: "Sign-in", value: p.signedIn === false && "Hasn't signed in yet. The site matches them by this email when they do." },
              { label: "Here since", value: showDay(p.createdAt) },
              { label: "Approved", value: approved && p.approvedAt && `${showDay(p.approvedAt)}${p.approvedBy ? ` by ${p.approvedBy}` : ""}` },
              { label: "LinkedIn", value: link(p.linkedin) },
              { label: "GitHub", value: link(p.github) },
              { label: "Instagram", value: link(p.instagram) },
            ]} />
          </Panel>
          {mine && !self && (p.avatar || (top && !undecided)) && (
            <Panel title="Less often">
              <div className={styles.rare}>
                {p.avatar && (
                  <div>
                    <p>If the picture isn&apos;t them, or isn&apos;t right for the site.</p>
                    <ConfirmButton small action={removePhoto} fields={{ id }} label="Remove their photo" title={`Remove ${p.name}'s photo?`} what="The site shows their initials instead. They can add another one themselves." confirm="Remove the photo" keep="Keep it" />
                  </div>
                )}
                {top && approved && (
                  <>
                    <div>
                      <p>They&apos;ve graduated, or finished their time here.</p>
                      <ConfirmButton small bad={false} action={markAlumni} fields={{ id }} label="Mark as alumni" title={`Mark ${p.name} as alumni?`} what="They leave the members wall and lose the dashboard. Their past events and certificates stay. You can bring them back, but as a member: their title and any access have to be given again." confirm="Mark as alumni" />
                    </div>
                    <div>
                      <p>They shouldn&apos;t be on the team.</p>
                      <ConfirmButton small action={declinePeople} fields={{ ids: id, off: "yes" }} label="Take them off the team" title={`Take ${p.name} off the team?`} what="They leave the members wall and lose the dashboard straight away, and their photo is deleted. They keep their account and can come to events. No mail is sent." confirm="Take them off" keep="Keep them" />
                    </div>
                  </>
                )}
                {top && p.status === "alumni" && (
                  <div>
                    <p>Marked by mistake, or back for another year.</p>
                    <InlineAction action={bringBack} fields={{ id }}>Bring them back</InlineAction>
                  </div>
                )}
              </div>
            </Panel>
          )}
        </>
      }>
        {!mine && <Note>{self ? "This is you. Your year, photo and links are on your own page. The president can change the rest." : top && atLeast(p.access, "core") ? `They have ${accessName[p.access].toLowerCase()} access, so only ${atLeast(p.access, "vice_president") ? "a president" : "the president or vice president"} can change them.` : p.domain === me.domain ? "Only the president or vice president can change another lead." : `They're in ${domainLabel(p.domain) ?? "no domain yet"}. Only that domain's lead and the president can change them.`}</Note>}
        {p.why && (
          <Panel title="What they wrote" line={p.askedAt && `They applied to ${domainLabel(p.domain) ?? "the chapter"}, ${showDay(p.askedAt)}.`}>
            <p className={styles.said}>{p.why}</p>
            {p.made && <><h3>Something they&apos;ve made, or want to make</h3><p className={styles.said}>{p.made}</p></>}
          </Panel>
        )}
        {!answers && p.status === "waiting" && <Note>The lead of {domainLabel(p.domain) ?? "their domain"}, the president or the vice president decides this one. If you know them, tell them what you think.</Note>}
        {(top || (answers && p.status === "waiting")) && undecided && (
          <Panel title={p.status === "waiting" ? "Do you want them in?" : p.status === "declined" ? "They aren't a member" : "They have an account and nothing more"} line={p.domain ? "Once approved, they show on the members wall and can open the dashboard." : "Let them apply, or pick a domain for them below and approve them yourself."}>
            <div className={styles.end}>
              {p.domain && <InlineAction small={false} look="solid" action={approvePeople} fields={{ ids: id, seen: p.seen }} sending="Approving" about={p.name}>Approve them</InlineAction>}
              {p.status !== "waiting"
                ? <InlineAction small={false} action={letApply} fields={{ id, may: p.mayApply ? "no" : "yes" }}>{p.mayApply ? "Don't let them apply" : "Let them apply"}</InlineAction>
                : <InlineAction small={false} bad action={declinePeople} fields={{ ids: id }} sending="Declining">Decline</InlineAction>}
            </div>
          </Panel>
        )}
        {mayUndo(me, p) && (
          <Panel title={approved ? "You approved them" : "You declined them"} line="Not what you meant? You can take your own answer back for an hour.">
            <div><InlineAction small={false} action={putBack} fields={{ ids: id }} about={p.name}>Put back in waiting</InlineAction></div>
          </Panel>
        )}
        {mine && (
          <Panel title="Details" line={approved ? "What the members wall shows about them." : undefined}>
            <ActionForm key={p.status} action={saveDetails} buttons={<SubmitButton look={undecided && p.domain ? "clear" : "solid"}>Save details</SubmitButton>} fields={{ id }} defaults={{ name: p.name, domain: p.domain, year: p.year, title: p.title, sort: p.sort }}>
              <DashField label="Name" name="name" maxLength={80} autoComplete="off" hint="Fix it here if they signed up with a joke." />
              <FieldRow>
                {top && <DashSelect label="Domain" name="domain" options={domainOptions} pick={bare ? "No domain" : undefined} optional={bare} />}
                <DashSelect label="Year" name="year" options={yearOptions} pick="Not said" optional />
              </FieldRow>
              {!top && <p className={styles.quiet}>In the wrong domain? Ask the president to move them.</p>}
              {top && (
                <FieldRow>
                  <DashField label="Title" name="title" maxLength={60} hint="Such as Web lead. It gives no access, but it decides where they show on the site: a title ending in “lead” is a domain lead, “Member” is a member, anything else is the core team." />
                  <DashField label="Order" name="sort" type="number" min={0} max={9999} inputMode="numeric" hint="Lower comes first. Most people are 100." />
                </FieldRow>
              )}
            </ActionForm>
          </Panel>
        )}
        {top && mine && approved && (
          <Panel title="Access" line={self ? "This is your own access. Take care." : "What they can do in this dashboard. It changes the moment you save."}>
            <ActionForm action={setAccess} buttons={<SubmitButton look="clear" sending="Changing">Change access</SubmitButton>} fields={{ id }}>
              <fieldset className={styles.levels}>
                <legend className="sr-only">Access for {p.name}</legend>
                {levels.filter((l) => me.access === "president" || !isTop(l.value) || l.value === p.access).map((l) => (
                  <label key={l.value}>
                    <input type="radio" name="access" value={l.value} defaultChecked={l.value === p.access} />
                    <strong>{l.label}</strong>
                    <p>{l.can}</p>
                  </label>
                ))}
              </fieldset>
            </ActionForm>
          </Panel>
        )}
      </Split>
    </>
  );
}
