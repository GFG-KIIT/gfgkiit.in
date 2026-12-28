import type { ReactNode } from "react";
import { FilterSelect, LinkTabs, PageHead, showDay, showWhen, Status, type Tone } from "@/components/dash";
import { nameOfDomain } from "@/components/join/words";
import { isTop } from "@/lib/access";
import type { Me } from "@/lib/session";
import type { Applicant, Decision, Drive, DriveState, Stage } from "./data";
import s from "./recruitment.module.css";

const states = (d: DriveState): [string, Tone] =>
  d.state === "draft" ? ["Draft", "waiting"] : d.state === "released" ? ["Results are out", "good"] : d.state === "closed" ? ["Closed", "plain"]
    : d.taking ? ["Open", "good"] : d.over ? ["Past its closing time", "waiting"] : ["Opens later", "waiting"];
export const DriveStatus = ({ drive }: { drive: DriveState }) => { const [words, tone] = states(drive); return <Status tone={tone}>{words}</Status>; };
export const driveDates = (d: Pick<Drive, "opensAt" | "closesAt">) => `${showDay(d.opensAt)} to ${showWhen(d.closesAt)}`;

export const base = (drive: { slug: string }) => `/dashboard/recruitment/${drive.slug}`;
export const nameOf = (a: Pick<Applicant, "name">) => a.name ?? "Name not visible to you";

/** The same top on every page of one drive. */
export function DriveHead({ drive, me, actions, children }: { drive: Drive; me: Me; actions?: ReactNode; children?: ReactNode }) {
  const at = base(drive);
  return (
    <>
      <PageHead back={{ href: "/dashboard/recruitment", label: "recruitment" }} title={drive.title} line={<span className={s.line}><DriveStatus drive={drive} /> {driveDates(drive)}</span>} actions={actions} />
      <div className={s.bar}>
        <LinkTabs label="Parts of this drive" items={[{ href: at, label: "Applications" }, { href: `${at}/interviews`, label: "Interviews" }, { href: `${at}/results`, label: "Results" }, ...(isTop(me.access) ? [{ href: `${at}/settings`, label: "Settings" }] : [])]} />
        {children}
      </div>
    </>
  );
}

/** The president and vice president see every domain and can narrow it down. A lead only ever has their own, so there’s nothing to pick. */
export const DomainFilter = ({ drive, me }: { drive: Drive; me: Me }) => isTop(me.access) && drive.domains.length > 1
  ? <FilterSelect label="Domain" param="domain" all="All domains" options={drive.domains.map((d) => ({ value: d, label: nameOfDomain(d) }))} /> : null;
/** Why a lead sees nothing in a drive that doesn’t include their domain. */
export const notTheirs = (drive: Drive, me: Me) => !isTop(me.access) && !(me.domain && drive.domains.includes(me.domain));

export const StageStatus = ({ stage, startsAt }: { stage: Stage; startsAt?: Date | null }) =>
  stage === "withdrawn" ? <Status>Withdrawn</Status> : stage === "applied" ? <Status>Applied</Status> : <Status tone={startsAt ? "good" : "waiting"}>{startsAt ? "Interview booked" : "Hasn’t picked a time"}</Status>;
export const DecisionStatus = ({ decision }: { decision: Decision }) =>
  <Status tone={decision === "undecided" ? "waiting" : decision === "yes" ? "good" : "bad"}>{{ undecided: "Undecided", yes: "Yes", no: "No" }[decision]}</Status>;

/** The average, or why it isn’t shown yet. */
export const scoreLine = (a: Pick<Applicant, "mine" | "given" | "average">) =>
  !a.given ? "No scores yet" : a.average === null ? `${a.given} ${a.given === 1 ? "score" : "scores"}, shown after yours` : `${a.average} from ${a.given}`;

/** Links in an answer open in a new tab. Everything else stays plain text. */
export function Answer({ children }: { children: string }) {
  return children.split(/(https?:\/\/[^\s<>"]+)/g).map((part, i) => (i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer nofollow">{part}</a> : part));
}
