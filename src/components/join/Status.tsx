import type { ReactNode } from "react";
import { showDay, showTime } from "@/components/dash/helpers";
import { callLink } from "@/components/dash-meetings/words";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { ButtonLink } from "@/components/site/ui";
import { domains } from "@/lib/content";
import { wired } from "@/lib/env";
import { type FreeDay, News, PickTime, Withdraw } from "./Buttons";
import type { Mine, Slot } from "./drives";
import s from "./join.module.css";
import { nameOfDomain, type Question } from "./words";

/** Only promises a mail when mail works. */
const where = () => (wired.mailsPeople() ? "here and by mail" : "on this page");

const byDay = (slots: Slot[]) => slots.reduce<FreeDay[]>((days, slot) => {
  const day = showDay(slot.startsAt);
  if (days.at(-1)?.day !== day) days.push({ day, slots: [] });
  days.at(-1)!.slots.push({ id: slot.id, time: showTime(slot.startsAt), place: slot.place });
  return days;
}, []);

/** A sheet with the metal beside it. */
export function Desk({ shape, children }: { shape: Parameters<typeof MetalSlot>[0]["shape"]; children: ReactNode }) {
  return (
    <div className={s.desk}>
      <div className={s.sheet}>{children}</div>
      <MetalSlot shape={shape} className={s.metal} />
    </div>
  );
}
export const shapeOf = (domain: string) => domains.find((d) => d.slug === domain)?.slug ?? "steps";

export function Sent({ answers, questions }: { answers: Mine["answers"]; questions: Question[] }) {
  return (
    <details className={s.fold}>
      <summary>What you sent</summary>
      <dl>
        {questions.map((q) => (
          <div key={q.id}>
            <dt>{q.label}</dt>
            <dd>{answers[q.id] || "You left this one empty."}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

const Leave = ({ mine, open }: { mine: Mine; open: boolean }) => (
  <Withdraw application={mine.id}>{open ? "We stop considering you. You can apply again until the drive closes." : "We stop considering you, and you won’t get a result. The drive has closed, so you can’t apply again."}</Withdraw>
);

/** Words for "we have it". Says the same thing whether or not anyone has been invited. */
export function Received({ mine, open, questions, action }: { mine: Mine; open: boolean; questions: Question[]; action?: ReactNode }) {
  return (
    <>
      <News>We have it</News>
      <p className="t-lead">You applied for {nameOfDomain(mine.domain)}. {open ? "You can still change your answers until the drive closes." : "The drive has closed, and we’re reading."}</p>
      <p>If we’d like to talk first, you’ll pick a time on this page. Either way, everyone hears the result on the same day, {where()}.</p>
      {action}
      <Sent answers={mine.answers} questions={questions} />
      <Leave mine={mine} open={open} />
    </>
  );
}

export function Interview({ mine, open, questions }: { mine: Mine; open: boolean; questions: Question[] }) {
  const { slot, free } = mine;
  const days = byDay(free), call = callLink(slot?.place ?? null);
  return (
    <Desk shape={shapeOf(mine.domain)}>
      {slot?.started ? (
        <>
          <News>Thanks for talking to us</News>
          <p className="t-lead">Your interview was {showDay(slot.startsAt)} at {showTime(slot.startsAt)}. Nothing left to do now.</p>
          <p>Everyone hears the result on the same day, {where()}.</p>
        </>
      ) : slot ? (
        <>
          <News>See you {showDay(slot.startsAt)}</News>
          <dl className={s.facts}>
            <div><dt>Time</dt><dd>{showTime(slot.startsAt)}</dd></div>
            <div><dt>Place</dt><dd>{call ? <a href={call.href} target="_blank" rel="noopener noreferrer">Join at {call.host}</a> : slot.place}</dd></div>
            <div><dt>For</dt><dd>{nameOfDomain(mine.domain)}, about {slot.minutes} minutes</dd></div>
          </dl>
          <p>All times are Indian time. Can’t make it? You can change the time until it starts.</p>
          {days.length > 0
            ? <details className={s.fold}><summary>Pick another time</summary><PickTime application={mine.id} days={days} submit="Move to this time" /></details>
            : <p>There’s no other free time at the moment.</p>}
        </>
      ) : (
        <>
          <News>We’d like to talk to you</News>
          <p className="t-lead">You applied for {nameOfDomain(mine.domain)}, and we want to hear more. {days.length ? "Pick a time that suits you." : "The interview times aren’t up yet. Look here again soon."}</p>
          {days.length > 0 && <p>All times are Indian time. You can change it until it starts.</p>}
          {days.length > 0 && <PickTime application={mine.id} days={days} submit="Take this time" />}
        </>
      )}
      <Sent answers={mine.answers} questions={questions} />
      <Leave mine={mine} open={open} />
    </Desk>
  );
}

export function Result({ mine, first, stays }: { mine: Mine; first: string; /** Runs something already, so a yes doesn’t move them. */ stays: boolean }) {
  const domain = nameOfDomain(mine.domain);
  if (mine.result === "yes") return (
    <Desk shape="mark">
      <News>It’s a yes, {first}</News>
      <p className="t-lead">{stays ? `${domain} said yes.` : `You’re in ${domain}.`} We’re glad you applied.</p>
      <p>{stays ? "Your access and your domain stay as they are for now. The president or vice president changes them if you’re moving." : "Your pass is ready. Add a photo and your links, then come and find us at the next event."}</p>
      <div className={s.send}>
        <ButtonLink href="/me">Open my pass</ButtonLink>
        <ButtonLink href="/events" look="clear">See the events</ButtonLink>
      </div>
    </Desk>
  );
  return (
    <Desk shape={shapeOf(mine.domain)}>
      <News>Not this time, {first}</News>
      <p className="t-lead">We won’t be taking you into {domain} in this drive. We know that’s not what you hoped to read, and thank you for the time you put in.</p>
      <p>This is one answer to one application. You can apply again when the next drive opens, for {domain} or something else, and our events don’t need an application.</p>
      <div className={s.send}>
        <ButtonLink href="/events">See the events</ButtonLink>
        <ButtonLink href="/contact" look="clear">Ask us something</ButtonLink>
      </div>
    </Desk>
  );
}
