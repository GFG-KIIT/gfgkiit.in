import Link from "next/link";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { site } from "@/lib/content";
import styles from "./NotFound.module.css";

export function NotFound() {
  return (
    <main id="main" className={`studio wrap ${styles.lost}`}>
      <MetalSlot shape="lost" className={styles.metal} />
      <div>
        <h1 className="t-hero">Last seen in your address bar</h1>
        <p className="t-lead">There&apos;s no page here (404). Either we moved it or it never existed, and nobody is owning up. These ones have been handed in:</p>
        <ul className={styles.tags}>
          {site.nav.map((n) => (
            <li key={n.href}><Link href={n.href}>{n.label}</Link></li>
          ))}
        </ul>
      </div>
    </main>
  );
}
