import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { showWhen } from "@/components/dash/helpers";
import { Apply, Editable } from "@/components/join/Apply";
import { News, Withdraw } from "@/components/join/Buttons";
import { getDrives, getMyDrives, getMyRequest, getOpen, type PublicDrive } from "@/components/join/drives";
import s from "@/components/join/join.module.css";
import { Desk, Sent, shapeOf } from "@/components/join/Status";
import { memberQuestions, nameOfDomain } from "@/components/join/words";
import { MetalFirst } from "@/components/metal/MetalFirst";
import { NoScript } from "@/components/site/NoScript";
import { ButtonLink } from "@/components/site/ui";
import { domains, site } from "@/lib/content";
import { wired } from "@/lib/env";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Join", description: `Any KIIT student can come to our events. To be a member of ${site.name} you apply, and the lead of your domain or the president decides.` };

export default async function JoinPage() {
  const [drives, open] = await Promise.all([getDrives(), getOpen()]);
  const now = drives?.filter((d) => d.phase === "open" || d.phase === "soon") ?? [];
  const reading = drives?.filter((d) => d.phase === "over") ?? [];
  const driving = now.some((d) => d.phase === "open");
  return (
    <main id="main" className={`studio ${s.page}`}>
      <div className={`wrap ${s.index}`}>
        <div className={s.words}>
          <h1 className="t-hero">Events are open. Members are picked.</h1>
          <p className="t-lead">Any KIIT student can make an account with their college mail and RSVP to our events. For most people that’s all you need.</p>
          <p className="t-lead">Members also work on the chapter, with their domain’s tasks and meetings. To be one you apply, and the lead of your domain or the president decides.</p>
          {drives === null && <p className={s.note}>The list of recruitment drives didn’t load. Give it a minute and reload the page.</p>}
          <Suspense fallback={null}><Yours /></Suspense>
        </div>
        <MetalFirst shape="people" className={s.metal} />
        {now.length > 0 && <ul className={s.drives}>{now.map((d) => <Drive key={d.slug} drive={d} />)}</ul>}
        <div className={s.ask}>
          <Suspense fallback={<div className={s.waiting} role="status">Checking whether you can apply<NoScript what="Applying" /></div>}><You open={open} driving={driving} /></Suspense>
        </div>
        {reading.length > 0 && (
          <section className={s.reading}>
            <h2 className="t-item">Closed, and we’re reading</h2>
            <ul>
              {reading.map((d) => <li key={d.slug}><Link href={`/join/${d.slug}`}>{d.title}</Link> {d.early ? "has closed" : `closed ${showWhen(d.closesAt)}`}. Applied? Your answer will be there.</li>)}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}

/** The way in without a drive. While one is open everybody goes through that, except the people a president picked. */
async function You({ open, driving }: { open: boolean; driving: boolean }) {
  const me = await getMe().catch(() => null);
  if (!me) return driving ? null : (
    <Desk shape="steps">
      <h2 className="t-title">{open ? "Applications are open" : "Applications are closed right now"}</h2>
      <p>{open ? "Sign in with your KIIT account. We ask for a domain, why you want in, and something you’ve made if you have it." : "When they open, the form is on this page. You can make an account and come to events any time."}</p>
      {wired.google() || wired.local() ? (
        <div className={s.send}><ButtonLink href="/sign-in?next=/join" prefetch={false}>{open ? "Sign in to apply" : "Make an account"}</ButtonLink><ButtonLink href="/events" look="clear">See the events</ButtonLink></div>
      ) : <p className={s.note}>Sign-in isn’t switched on yet, so nobody can apply here for now.</p>}
    </Desk>
  );
  if (me.status === "new") return (
    <Desk shape="steps">
      <h2 className="t-title">Finish your account first</h2>
      <p>Two answers, and it’s yours.</p>
      <div className={s.send}><ButtonLink href="/welcome">Finish it</ButtonLink></div>
    </Desk>
  );
  if (me.status === "approved" || me.status === "alumni") return (
    <Desk shape="mark">
      <News>{me.status === "approved" ? "You’re a member already" : "You’ve been a member"}</News>
      <p>{me.status === "approved" ? "Nothing to apply for. Your domain’s tasks and meetings are in the dashboard." : "You’re down as alumni now. Want to come back? Write to us, and the president can add you again."}</p>
      <div className={s.send}>{me.status === "approved" ? <ButtonLink href="/dashboard">Open the dashboard</ButtonLink> : <ButtonLink href="/contact">Write to us</ButtonLink>}</div>
    </Desk>
  );

  const mine = await getMyRequest();
  const form = { owner: me.personId, domains, questions: memberQuestions };
  const answers = { why: mine.why ?? "", made: mine.made ?? "" };
  if (me.status === "waiting") return (
    <Editable {...form} sent={mine.domain ? { domain: mine.domain, answers } : undefined}>
      <News>We have your application</News>
      <p className="t-lead">You asked to be a member of {mine.domain ? nameOfDomain(mine.domain) : "the chapter"}. The domain’s lead or the president reads it and decides{wired.mailsPeople() ? ". If it’s a yes, you get a mail" : ", and the answer shows up on your pass"}.</p>
      <p>Until then your account works as before, RSVPs included.</p>
      {mine.why && <Sent answers={answers} questions={memberQuestions} />}
      <Withdraw me={me.personId}>We delete what you wrote. Your account and your RSVPs stay.{!open && !mine.picked && !driving && " Applications are closed, so you can’t send it again until they open."}</Withdraw>
    </Editable>
  );
  if (mine.may && (!driving || mine.picked)) return (
    <Apply {...form} sent={undefined} note={`${mine.picked ? "You’ve been asked to apply. " : ""}The lead of the domain you pick, the president and the vice president read this and decide.`} />
  );
  if (driving) return null;
  return (
    <Desk shape={shapeOf(mine.domain ?? "")}>
      <News>Applications are closed right now</News>
      <p>When they open, the form is on this page. Your account already gets you into every event.</p>
      <div className={s.send}><ButtonLink href="/events">See the events</ButtonLink></div>
    </Desk>
  );
}

function Drive({ drive: d }: { drive: PublicDrive }) {
  const open = d.phase === "open";
  return (
    <li className={s.sheet}>
      <h2 className="t-title">{d.title}</h2>
      {d.intro && <p className={s.intro}>{d.intro}</p>}
      <p className={s.names}>{d.domains.map(nameOfDomain).join(", ")}</p>
      <div className={s.send}>
        {open ? <Suspense fallback={<ButtonLink href={`/join/${d.slug}`}>Read and apply</ButtonLink>}><Way slug={d.slug} /></Suspense> : <ButtonLink href={`/join/${d.slug}`} look="clear">See what it asks</ButtonLink>}
        <p>{open ? <>Open until {showWhen(d.closesAt)}.</> : <>Opens {showWhen(d.opensAt)}.</>}</p>
      </div>
    </li>
  );
}

/** Whoever has applied already goes back to what they sent. */
async function Way({ slug }: { slug: string }) {
  const mine = (await getMe().catch(() => null)) ? await getMyDrives().catch(() => []) : [];
  const sent = mine.some((a) => a.slug === slug && a.stage !== "withdrawn");
  return <ButtonLink href={`/join/${slug}`} look={sent ? "clear" : "solid"}>{sent ? "See your application" : "Read and apply"}</ButtonLink>;
}

/** The way back for someone who already applied. */
async function Yours() {
  const me = await getMe().catch(() => null);
  if (!me) return null;
  const mine = await getMyDrives().catch(() => []);
  if (!mine.length) return null;
  return (
    <section className={s.yours}>
      <h2 className="t-item">Your applications</h2>
      <ul>
        {mine.map((a) => (
          <li key={a.slug}>
            <Link href={`/join/${a.slug}`}>{a.title}</Link>, {nameOfDomain(a.domain)}. {a.stage === "withdrawn" ? "You withdrew." : a.released ? "The result is in." : a.stage === "interview" ? "You’re invited to talk to us." : "We have it."}
          </li>
        ))}
      </ul>
    </section>
  );
}
