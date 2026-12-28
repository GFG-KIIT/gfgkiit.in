import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import s from "@/components/account/account.module.css";
import { Welcome } from "@/components/account/Welcome";
import { NEXT_COOKIE, safeNext } from "@/lib/account";
import { site } from "@/lib/content";
import { asMe, getMe } from "@/lib/session";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

export default function WelcomePage() {
  return (
    <main id="main">
      <section className={`on-paper ${s.page} ${s.pearl}`}>
        <Suspense fallback={<div className={s.waiting} />}><First /></Suspense>
      </section>
    </main>
  );
}

async function First() {
  const me = await getMe();
  if (!me) redirect("/sign-in?next=/me");
  // "student" stays here too: that's the moment right after saving, when the pass is poured.
  if (me.status !== "new" && me.status !== "student") redirect("/me");
  const [mine] = await asMe((tx) => tx<{ year: number | null }[]>`select year from people where id = app.me()`);
  return (
    <Welcome
      me={me.personId}
      saved={me.status === "student"}
      // app.arrive() writes this when Google sent no name.
      name={me.name === "New member" ? "" : me.name}
      year={mine.year}
      next={safeNext((await cookies()).get(NEXT_COOKIE)?.value)}
      chapter={site.name}
    />
  );
}
