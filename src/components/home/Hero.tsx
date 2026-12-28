import { ButtonLink } from "@/components/site/ui";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { domains, site } from "@/lib/content";
import styles from "./hero.module.css";

const count: Record<number, string> = { 11: "Eleven", 12: "Twelve", 13: "Thirteen", 14: "Fourteen", 15: "Fifteen", 16: "Sixteen" };

/** A tangle of chrome and glass that turns, as you scroll, until from one exact angle it is the mark. */
export function Hero() {
  return (
    <section className={styles.hero} data-metal-hero>
      <div className={styles.pin}>
        <MetalSlot shape="hero" className={styles.metal} />
        <h1 className={styles.title}>
          <span>{count[domains.length] ?? domains.length} domains. </span>
          <span className={styles.clicks}>One chapter.</span>
        </h1>
        <div className={styles.side}>
          <p>{site.intro}</p>
          <p className={styles.actions}>
            <ButtonLink href="/join">Join the chapter</ButtonLink>
            <ButtonLink look="quiet" href="/events">
              See what&apos;s on
            </ButtonLink>
          </p>
        </div>
      </div>
    </section>
  );
}
