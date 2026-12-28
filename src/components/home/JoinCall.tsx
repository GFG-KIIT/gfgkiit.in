import { MetalSlot } from "@/components/metal/MetalSlot";
import { ButtonLink } from "@/components/site/ui";
import styles from "./join-call.module.css";

/** The metal pulls itself back into the mark, then the footer's pool takes it. */
export function JoinCall() {
  return (
    <section id="join" className={`studio ${styles.join}`} aria-labelledby="join-title">
      <MetalSlot shape="mark" className={styles.metal} />
      <div className={`wrap ${styles.words}`}>
        <h2 id="join-title" className="t-hero">Bring a laptop. We’ll find you a chair.</h2>
        <div className={styles.go}>
          <p className="t-lead">You don’t need to be good at this yet. That’s the part we do together.</p>
          <div className={styles.buttons}>
            <ButtonLink href="/join">Join the chapter</ButtonLink>
            <ButtonLink href="/events" look="quiet">See what’s coming up</ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}
