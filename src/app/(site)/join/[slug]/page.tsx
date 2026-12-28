import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { showWhen } from "@/components/dash/helpers";
import { Apply, Editable } from "@/components/join/Apply";
import { News } from "@/components/join/Buttons";
import { Look } from "@/components/join/Choice";
import { getDrives, getMine, type PublicDrive } from "@/components/join/drives";
import s from "@/components/join/join.module.css";
import { Desk, Interview, Received, Result } from "@/components/join/Status";
import { ButtonLink } from "@/components/site/ui";
import { atLeast } from "@/lib/access";
import { firstName } from "@/lib/account";
import { domains } from "@/lib/content";
import { wired } from "@/lib/env";
import { getMe } from "@/lib/session";

/** The title waits for the drive, so an address that isn’t there can still answer 404. Everything personal streams in after it. */
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/join/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const drive = (await getDrives())?.find((d) => d.slug === slug);
  return drive ? { title: drive.title, description: drive.intro.slice(0, 160) || "Apply to join GFG KIIT." } : { title: "No such drive" };
}

const dates = (d: PublicDrive) => ({
  soon: `Opens ${showWhen(d.opensAt)} and closes ${showWhen(d.closesAt)}.`,
  open: `Open until ${showWhen(d.closesAt)}.`,
  over: `${d.early ? "Closed" : `Closed ${showWhen(d.closesAt)}`}. Results come out once everyone has been read.`,
  released: "This drive is finished, and the results are out.",
})[d.phase];

export default async function DrivePage({ params }: PageProps<"/join/[slug]">) {
  const { slug } = await params;
  const drives = await getDrives();
  const drive = drives?.find((d) => d.slug === slug);
  if (drives && !drive) notFound();
  return (
    <main id="main" className={`studio ${s.page}`}>
      <div className="wrap">
        <header className={s.top}>
          <h1 className="t-hero">{drive ? drive.title : "We can’t open this right now"}</h1>
          {!drive && <p className="t-lead">The drive didn’t load. Give it a minute and reload the page.</p>}
          {drive?.intro && <p className={`t-lead ${s.intro}`}>{drive.intro}</p>}
          {drive && <p className={s.when}>{dates(drive)}</p>}
        </header>
        {drive && <Suspense fallback={<div className={s.waiting} role="status">Checking whether you’ve applied</div>}><You drive={drive} /></Suspense>}
      </div>
    </main>
  );
}

/** Everything here depends on who is asking, so none of it is cached. */
async function You({ drive }: { drive: PublicDrive }) {
  const { slug, phase } = drive;
  const choices = domains.filter((d) => drive.domains.includes(d.slug));
  const closes = showWhen(drive.closesAt);
  const me = await getMe();

  if (!me) {
    const signIn = <ButtonLink href={`/sign-in?next=${encodeURIComponent(`/join/${slug}`)}`} look={phase === "open" ? "solid" : "clear"} prefetch={false}>{phase === "open" ? "Sign in to apply" : "Sign in to see yours"}</ButtonLink>;
    const able = wired.google() || wired.local();
    const off = !able && <p className={s.note}>Sign-in isn’t switched on yet, so nobody can apply here for now.</p>;
    if (phase === "over" || phase === "released") return (
      <Desk shape="steps">
        <h2 className="t-title">Did you apply?</h2>
        <p className="t-lead">Sign in and this page shows where yours is. Nobody else can see it.</p>
        {off || <div className={s.send}>{signIn}</div>}
      </Desk>
    );
    return (
      <Look domains={choices}>
        <Asks drive={drive} />
        {off || (phase === "open" && <div className={s.send}>{signIn}<p>Use your KIIT Google account.</p></div>)}
      </Look>
    );
  }

  const found = await getMine(slug);
  if (!found) notFound();
  const { mine, open, released } = found;
  const form = { slug, owner: me.personId, domains: choices, questions: found.questions, closes };
  const sent = mine ? { domain: mine.domain, answers: mine.answers } : undefined;

  if (mine && mine.stage !== "withdrawn") {
    if (released && mine.result !== "waiting") return <Result mine={mine} first={firstName(me.name)} stays={atLeast(me.access, "lead") && me.domain !== mine.domain} />;
    if (mine.stage === "interview") return <Interview mine={mine} open={open} questions={found.questions} />;
    const received = <Received mine={mine} open={open} questions={found.questions} />;
    return open ? <Editable {...form} sent={sent}>{received}</Editable> : <Desk shape={choices.find((d) => d.slug === mine.domain)?.slug ?? "steps"}>{received}</Desk>;
  }
  if (open) {
    const note = mine ? "You withdrew your application. Send it again if you’ve changed your mind."
      : me.access === "member" ? "You’re already a member. If this is a yes, your pass moves to the domain you pick here."
      : atLeast(me.access, "lead") ? "You already lead or run part of the chapter. A yes here doesn’t move you to another domain by itself. The president or vice president does that." : undefined;
    return <Apply {...form} sent={sent} note={note} />;
  }
  if (phase === "soon") return <Look domains={choices}><Asks drive={drive} /></Look>;
  return (
    <Desk shape="steps">
      <News>{mine ? "You withdrew" : "You’re not in this one"}</News>
      <p className="t-lead">{mine ? "So there’s no result for you here." : released ? "You didn’t apply to this drive." : "This drive has closed, and you didn’t apply to it."} You can apply when the next one opens, and events don’t need an application.</p>
      <div className={s.send}><ButtonLink href="/events">See the events</ButtonLink></div>
    </Desk>
  );
}

/** What the form will ask, so nobody signs in to find out. */
const Asks = ({ drive }: { drive: PublicDrive }) => drive.questions.length > 0 && (
  <div className={s.asks}>
    <h2 className="t-item">What we ask</h2>
    <ol>{drive.questions.map((q) => <li key={q.id}>{q.label}{!q.required && " (optional)"}</li>)}</ol>
  </div>
);
