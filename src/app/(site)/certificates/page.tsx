import type { Metadata } from "next";
import { CodeForm } from "@/components/certificates/CodeForm";
import styles from "@/components/certificates/certificates.module.css";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { site } from "@/lib/content";
import { wired } from "@/lib/env";

export const metadata: Metadata = {
  title: "Check a certificate",
  description: `Type the code from a ${site.name} certificate and see whether it's real.`,
};

export default function CertificatesPage() {
  return (
    <main id="main" className={`studio wrap ${styles.ask}`}>
      <MetalSlot shape="mark" className={styles.metal} />
      <div>
        <h1 className="t-hero">Is it <span className="t-metal">real?</span></h1>
        <p className="t-lead">Every certificate from {site.name} has a code. Type it in and we&apos;ll tell you whose it is, and what for.</p>
        {wired.database() ? <CodeForm /> : (
          <p className={styles.off}>Certificates aren&apos;t switched on yet, so there&apos;s nothing to check here. For a paper one, write to <a href={`mailto:${site.email}`}>{site.email}</a>.</p>
        )}
      </div>
    </main>
  );
}
