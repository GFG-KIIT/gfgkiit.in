import Image from "next/image";
import { ButtonLink } from "@/components/site/ui";
import { SampleNote } from "@/components/site/SampleNote";
import { Near } from "@/components/site/Near";
import { Logo } from "@/components/site/Logo";
import { Cast } from "@/components/members/Cast";
import { countOf, domainName, domains } from "@/lib/content";
import { getPeople } from "@/lib/content-db";
import { TeamLeads } from "./TeamLeads";
import { TeamRack } from "./TeamRack";
import styles from "./team.module.css";

/** Slices of steel in a pass, and marks printed down a strap. The strap crops the ones it has no room for. */
const LAYERS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Core team: event passes hanging off one steel rail. Domain leads: a string of mercury where one bead swells for the row you're on. */
export async function Team() {
  const { coreTeam, domainLeads, sample } = await getPeople();
  const covered = domains.every((d) => domainLeads.some((m) => m.domain === d.slug));
  return (
    <section id="team" className={`on-paper ${styles.team}`} aria-labelledby="team-title">
      <div className={`wrap ${styles.head}`} data-alone={coreTeam.length ? undefined : ""}>
        <h2 id="team-title" className="t-title">The team running GFG KIIT</h2>
        <div className={styles.lead}>
          <p className="t-lead">
            {coreTeam.length
              ? `${countOf(coreTeam.length, "person looks", "people look")} after the events, the tech, the posts and the sponsors. Find a lanyard at any event and ask it anything.`
              : domainLeads.length ? `The core team isn't up here yet. ${covered ? "The people running each domain are." : domainLeads.length === 1 ? "One of the domain leads is." : "Some of the domain leads are."}` : "Their passes aren't printed yet. Everyone who's in so far is on the members wall."}
          </p>
          {sample && <SampleNote />}
          {!coreTeam.length && !domainLeads.length && <ButtonLink href="/members" look="clear">See the members</ButtonLink>}
        </div>
      </div>

      {coreTeam.length > 0 && <TeamRack count={coreTeam.length}>
        {coreTeam.map((m, i) => (
          <li key={i} className={styles.hang} data-pass>
            <Near />
            <div className={styles.swing}>
              <span className={styles.strap} aria-hidden="true">{LAYERS.map((n) => <Logo key={n} className={styles.mark} />)}</span>
              <span className={styles.shadow} aria-hidden="true" />
              <div className={styles.pass}>
                {LAYERS.map((n) => <span key={n} className={styles.edge} style={{ "--n": n } as React.CSSProperties} aria-hidden="true" />)}
                <span className={styles.rim} aria-hidden="true"><i /></span>
                <div className={styles.face} data-light>
                  <span className={styles.photo}>
                    {m.avatar ? <Image src={m.avatar} alt="" fill sizes={i ? "(min-width: 1100px) 260px, 230px" : "(min-width: 1100px) 500px, 290px"} /> : <Cast name={m.name} />}
                  </span>
                  <div className={styles.label}>
                    <h3 data-long={m.name.split(/[\s-]+/).some((w) => w.length > 12) || undefined}>{m.name}</h3>
                    <p>{m.role}</p>
                  </div>
                  <span className={styles.sheen} aria-hidden="true" />
                </div>
                <span className={styles.clasp} aria-hidden="true" />
              </div>
            </div>
          </li>
        ))}
      </TeamRack>}

      {domainLeads.length > 0 && <div className={`wrap ${styles.leads}`}>
        <div className={styles.leadsHead}>
          <h3>Stuck on something? Skip the group chat.</h3>
          <p className="t-lead">{covered ? `Every domain has ${domainLeads.length === domains.length ? "one person" : "someone"} who has` : countOf(domainLeads.length, "person here has", "people here have")} already broken it in the way you just did.</p>
          <ButtonLink href="/members" look="quiet">See all the members</ButtonLink>
        </div>
        <TeamLeads leads={domainLeads.map((m) => ({ name: m.name, avatar: m.avatar, domain: domainName(m.domain) ?? m.role }))} />
      </div>}
      {coreTeam.length > 0 && !domainLeads.length && <div className={`wrap ${styles.rest}`}><ButtonLink href="/members" look="quiet">See all the members</ButtonLink></div>}
    </section>
  );
}
