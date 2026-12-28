import { CodeForm } from "@/components/certificates/CodeForm";
import styles from "@/components/certificates/certificates.module.css";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { site } from "@/lib/content";

export default function NoSuchCertificate() {
  return (
    <main id="main" className={`studio wrap ${styles.ask}`}>
      <MetalSlot shape="mark" className={styles.metal} />
      <div className={styles.plain}>
        <h1 className="t-hero">We don&apos;t know this one</h1>
        <p className="t-lead">No {site.name} certificate has that code. It may be a typing mistake, so try it once more. If it still isn&apos;t here, we didn&apos;t issue it.</p>
        <CodeForm />
      </div>
    </main>
  );
}
