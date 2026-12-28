import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import s from "@/components/account/account.module.css";
import { ForgetDrafts } from "@/components/join/draft";
import { MetalFirst } from "@/components/metal/MetalFirst";
import { Button, ButtonLink, Field } from "@/components/site/ui";
import { NoScript } from "@/components/site/NoScript";
import { safeNext } from "@/lib/account";
import { site } from "@/lib/content";
import { wired } from "@/lib/env";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in", description: `Sign in to ${site.name} with your KIIT Google account.`, robots: { index: false } };

/** Why someone was sent back here. The codes come from src/app/auth/enter.ts. */
const problems: Record<string, string> = {
  not_kiit: "That isn’t a KIIT address, so we didn’t keep it. Try again and pick the account ending in kiit.ac.in.",
  again: "That didn’t go through, and you’re not signed in. Try once more.",
  cancelled: "You turned back at Google, so nothing happened. Try again whenever you like.",
  unconfirmed: "Google hasn’t confirmed that address yet. Open your KIIT mail once, then try again.",
  deleted: "Your account is deleted. Thanks for being around. If you come back, you start fresh.",
};

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  const open = wired.google() || wired.local();
  return (
    <main id="main" className={`studio ${s.page}`}>
      <div className={`wrap ${s.desk}`}>
        <div className={s.words}>
          <h1 className="t-hero">{open ? "Sign in with KIIT" : "Not open yet"}</h1>
          {open ? (
            <>
              <p className="t-lead">One account for your pass, your RSVPs and your certificates. No new password to forget.</p>
              <Suspense fallback={
                <div className={`${s.sheet} ${s.waiting}`}>
                  <NoScript what="Signing in" />
                </div>
              }>
                <Ways searchParams={searchParams} />
              </Suspense>
            </>
          ) : (
            <>
              <p className="t-lead">Accounts are still being built, so there’s nothing to sign in to. Events are open to look at, and mail reaches us today.</p>
              <div className={s.row}>
                <ButtonLink href="/events">See the events</ButtonLink>
                <ButtonLink href="/contact" look="clear">Write to us</ButtonLink>
              </div>
            </>
          )}
        </div>
        <MetalFirst shape="mark" className={s.metal} />
      </div>
    </main>
  );
}

async function Ways({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getMe()) redirect(next ?? "/me");
  const problem = typeof params.problem === "string" && Object.hasOwn(problems, params.problem) ? params.problem : null;
  const where = next && <input type="hidden" name="next" value={next} />;
  return (
    <div className={s.sheet}>
      {problem === "deleted" && <ForgetDrafts />}
      {problem && <p role="alert" className={s.problem} data-tone={problem === "deleted" ? "plain" : "bad"}>{problems[problem]}</p>}
      {wired.google() && (
        <form action="/auth/google" method="post" className={s.way}>
          {where}
          <Button type="submit" className={s.wide}>Continue with Google</Button>
          <p>Google sends us your name, KIIT email and picture. We use the first two. The email never shows on the site, because it usually has your roll number in it.</p>
          <p>Any KIIT student can have an account. It gets you a seat at events, and it doesn’t make you a member: <Link href="/join">that’s a separate step</Link>.</p>
        </form>
      )}
      {wired.local() && (
        <form action="/auth/local" method="post" className={s.way} data-local>
          <h2 className="t-item">This computer only</h2>
          <p>A shortcut for testing. Type any KIIT address and you’re that person on this copy of the site. It doesn’t exist on the real one.</p>
          {where}
          <Field label="KIIT address" name="email" type="email" required autoComplete="off" placeholder="someone@kiit.ac.in" />
          <Button type="submit" look={wired.google() ? "clear" : "solid"} className={s.wide}>Sign in on this computer</Button>
        </form>
      )}
    </div>
  );
}
