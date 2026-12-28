"use client";

import { useEffect, useRef, useState } from "react";
import { saveWelcome } from "@/app/(site)/welcome/actions";
import { ActionForm, SubmitButton } from "@/components/dash/forms";
import { Pass } from "@/components/members/Pass";
import { ButtonLink } from "@/components/site/ui";
import { firstName } from "@/lib/account";
import s from "./account.module.css";
import { ProfileFields } from "./ProfileFields";

type Props = { me: string; saved: boolean; name: string; year: number | null; next: string | null; chapter: string };

/** The pass stays blank until the answers are saved. Then the page comes back as `saved`, and the name is poured. */
export function Welcome({ me, saved, name, year, next, chapter }: Props) {
  const [poured, setPoured] = useState(saved);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!saved || poured) return;
    // On a phone the pass is a screen or two above the button that was just pressed.
    scrollTo({ top: 0, behavior: "instant" });
    title.current?.focus({ preventScroll: true });
    const pour = setTimeout(() => setPoured(true), 450);
    return () => clearTimeout(pour);
  }, [saved, poured]);

  return (
    <div className={`wrap ${s.welcome}`}>
      <div className={s.side}>
        <Pass name={poured ? firstName(name) : "You"} line="KIIT student" label={`Your ${chapter} pass. ${poured ? name : "No name on it yet"}`} />
      </div>
      {saved ? (
        <div className={s.done}>
          <h1 ref={title} tabIndex={-1} className="t-title">That one’s yours, {firstName(name)}.</h1>
          <p className="t-lead">You can RSVP to any event now. Your seats and QR codes live on your pass.</p>
          <div className={s.row}>
            {next && next !== "/me" ? <><ButtonLink href={next}>Back to where you were</ButtonLink><ButtonLink href="/me" look="clear">Open my pass</ButtonLink></> : <><ButtonLink href="/events">See the events</ButtonLink><ButtonLink href="/me" look="clear">Open my pass</ButtonLink></>}
          </div>
        </div>
      ) : (
        <div className={s.ask}>
          <h1 className="t-title">You’re signed in. The pass is still blank.</h1>
          <p className="t-lead">Two answers and it’s yours.</p>
          <div className={s.sheet}>
            <ActionForm action={saveWelcome} fields={{ me }} defaults={{ name, year: year ?? "" }} buttons={<SubmitButton className={s.glass} sending="Pouring">Pour my pass</SubmitButton>}>
              <ProfileFields />
              <p className={s.open}><b>What’s public:</b> nothing. An account is for RSVPs and certificates, and only you, the president and the vice president see it. The team of an event you RSVP to sees your name, your KIIT email and what you typed for it.</p>
            </ActionForm>
          </div>
        </div>
      )}
    </div>
  );
}
