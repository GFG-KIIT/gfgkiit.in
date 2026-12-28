import { domains } from "@/lib/content";
import { smallStills } from "@/components/metal/small";
import { DomainPicker } from "./DomainPicker";
import styles from "./domains.module.css";

/** The only reason this isn't the picker itself: the list arrives as HTML, not as script. */
export function Domains() {
  return <DomainPicker domains={domains} pictures={domains.map((d) => (
    // One for each light. The hidden one, and both of them on a computer, are never downloaded.
    <span key={d.slug} className={styles.picture} aria-hidden="true">
      {(["dark", "light"] as const).map((tone) => {
        const { src, width, height } = smallStills[d.slug][tone];
        // eslint-disable-next-line @next/next/no-img-element -- already the right size, and the optimizer would only add a wait
        return <img key={tone} data-tone={tone} src={src} width={width} height={height} alt="" loading="lazy" decoding="async" />;
      })}
    </span>
  ))} />;
}
