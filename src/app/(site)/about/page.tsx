import type { Metadata } from "next";
import Link from "next/link";
import { Builds } from "@/components/about/Builds";
import { Pour } from "@/components/about/Pour";
import { Week } from "@/components/about/Week";
import styles from "@/components/about/about.module.css";
import { MetalFirst } from "@/components/metal/MetalFirst";
import { ButtonLink } from "@/components/site/ui";
import { bits, domains, firstMonth, paces, questions, site } from "@/lib/content";
import { getPeople } from "@/lib/content-db";

export const metadata: Metadata = {
  title: "About",
  description: `How ${site.name} works: how much time it takes, your first month, what it costs and how to become a member.`,
};

const nobodyYet = "Every job here is done by someone who also has classes tomorrow";
/** Says no more than the list of people does, and nothing at all from invented people or a list that has only just begun. */
async function whoRuns() {
  const { coreTeam, domainLeads, sample } = await getPeople();
  if (sample || coreTeam.length < 3) return { run: nobodyYet, all: false };
  const led = domains.filter((d) => domainLeads.some((m) => m.domain === d.slug)).length;
  const leads = led === domains.length ? "every domain has its own lead" : led > 0 && `${led} of our ${domains.length} domains ${led === 1 ? "has its" : "have their"} own lead`;
  return { run: [`${coreTeam.length} people run the chapter`, leads].filter(Boolean).join(" and "), all: true };
}

export default async function AboutPage() {
  const { run, all } = await whoRuns();
  return (
    <main id="main">
      <header className={`studio wrap ${styles.top}`}>
        <div>
          <h1 className="t-hero">What you&apos;d actually be joining</h1>
          <p className="t-lead">
            Students teaching students at KIIT. You pick one of {domains.length} domains and build something small next to someone who got stuck in the same place last year.
          </p>
        </div>
        <MetalFirst shape="mark" className={styles.mark} />
        <dl className={styles.facts}>
          <div><dt>Costs</dt><dd>Nothing</dd></div>
          <div><dt>Takes</dt><dd>As much time as you give it</dd></div>
          <div><dt>You should know</dt><dd>How to open a laptop</dd></div>
          <div><dt>Run by</dt><dd><Link href="/members">Students</Link></dd></div>
        </dl>
      </header>

      <Week bits={bits} paces={paces} />
      <Builds />

      <section id="month" className={`on-ink ${styles.month}`}>
        <h2 className="t-title wrap">Your first month, bad week included</h2>
        <div className={styles.sag}>
          <Pour radii={[9, 17, 5, 40]} thread={5} />
          <ol className={`wrap ${styles.weeks}`}>
            {firstMonth.map((w, i) => (
              <li key={w.title}>
                <span data-bead className={styles.point} aria-hidden="true" />
                <div>
                  <p className={styles.when}>Week {i + 1}</p>
                  <h3 className="t-item">{w.title}</h3>
                  <p>{w.line}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="questions" className={`on-paper ${styles.questions}`}>
        <div className="wrap">
          <h2 className="t-title">The questions people ask us quietly</h2>
          <dl>
            {questions.map((q) => (
              <div key={q.ask}>
                <dt>{q.ask}</dt>
                <dd><strong>{q.short}</strong><p>{q.long}</p></dd>
              </div>
            ))}
            <div>
              <dt>Who&apos;s in charge?</dt>
              <dd>
                <strong>Students.</strong>
                <p>{run}. <Link href="/members">{all ? "Here they all are." : "See the members page."}</Link></p>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section id="start" className={`studio ${styles.start}`}>
        <div className="wrap">
          <h2 className="t-hero">Come once. Decide after.</h2>
          <div className={styles.ways}>
            <div>
              <p className="t-lead">Pick something on the events page, sign in with your KIIT mail, and walk in. That&apos;s all an event needs.</p>
              <ButtonLink href="/events">See what&apos;s on</ButtonLink>
            </div>
            <div>
              <p className="t-lead">Want to work on the chapter itself? Apply to be a member. The lead of your domain or the president reads what you write and decides.</p>
              <ButtonLink href="/join" look="clear">How to become a member</ButtonLink>
            </div>
            <div>
              <p className="t-lead">Got a question we dodged, or a company that wants to work with us? Write to us and a student will read it.</p>
              <ButtonLink href="/contact" look="clear">Ask us</ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
