import type { Metadata } from "next";
import { JoinForm } from "@/components/members/JoinForm";
import { Wall } from "@/components/members/Wall";
import styles from "@/components/members/wall.module.css";
import { MetalFirst } from "@/components/metal/MetalFirst";
import { SampleNote } from "@/components/site/SampleNote";
import ui from "@/components/site/ui.module.css";
import { countOf, domains, site } from "@/lib/content";
import { getPeople } from "@/lib/content-db";

export const metadata: Metadata = {
  title: "Members",
  description: `The core team, domain leads and members of ${site.name}. Search the wall, or see what your own pass would look like.`,
};

export default async function MembersPage() {
  const { members: people, sample } = await getPeople();
  return (
    <main id="main">
      <section className={`studio ${styles.top}`}>
        <div className={`wrap ${styles.topGrid}`}>
          <div>
            <h1 className="t-hero">{people.length > 12 ? `${people.length} people` : countOf(people.length, "person", "people")}, cast in metal</h1>
            <p className="t-lead">Everyone the chapter picked so far. The bigger the drop, the more they signed up for.</p>
            {sample && <SampleNote />}
            {/* A plain link: Next's own does nothing when #join is already in the address. */}
            <a href="#join" className={`${ui.button} ${ui.clear}`}>Try a pass on</a>
          </div>
          <MetalFirst shape="people" className={styles.metal} />
        </div>
      </section>
      <Wall people={people} domains={domains} />
      <JoinForm domains={domains} chapter={site.name} />
    </main>
  );
}
