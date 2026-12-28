import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "@/components/certificates/certificates.module.css";
import { certificateUrl, checkCertificate } from "@/components/certificates/check";
import { SavePdf } from "@/components/certificates/SavePdf";
import { Sheet } from "@/components/certificates/Sheet";
import { canDraw, issuedWords, pictureSize, storyWords } from "@/components/certificates/words";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { ButtonLink } from "@/components/site/ui";
import ui from "@/components/site/ui.module.css";
import { site } from "@/lib/content";

/** Each code is looked up fresh, so one that was taken back stops counting at once. */
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/certificates/[code]">): Promise<Metadata> {
  const answer = await checkCertificate((await params).code);
  return {
    title: "Certificate",
    robots: { index: false, follow: false },
    // The owner shares this link, so the preview shows the certificate. The name stays out of the title and the address.
    ...(answer.state === "real" && canDraw(answer.certificate) && {
      openGraph: { title: `A certificate from ${site.name}`, url: certificateUrl(answer.certificate.code), images: [{ url: `${certificateUrl(answer.certificate.code)}/picture`, ...pictureSize, alt: `A certificate from ${site.name}` }] },
      twitter: { card: "summary_large_image" },
    }),
  };
}

/** Paper only: everything goes except the certificate and the boxes around it. In the page and not in a stylesheet, so it leaves with the page. */
const print = `@media print {
  @page { size: A4 landscape; margin: 0; }
  body *:not(:has([data-certificate]), [data-certificate], [data-certificate] *) { display: none !important; }
  html, body, body *:has([data-certificate]) { display: block !important; position: static !important; width: auto !important; max-width: none !important; min-height: 0 !important; height: auto !important; margin: 0 !important; padding: 0 !important; background: #fff !important; }
  [data-certificate] { position: absolute !important; top: 8mm; left: 11.3mm; width: 274.4mm !important; }
}`;

export default async function CertificatePage({ params }: PageProps<"/certificates/[code]">) {
  const answer = await checkCertificate((await params).code);
  if (answer.state === "unknown") notFound();
  if (answer.state === "off" || answer.state === "busy") {
    return (
      <main id="main" className={`studio wrap ${styles.ask}`}>
        <MetalSlot shape="mark" className={styles.metal} />
        <div className={styles.plain}>
          <h1 className="t-hero">{answer.state === "busy" ? "Too many tries" : "Can't check that yet"}</h1>
          <p className="t-lead">
            {answer.state === "busy" ? "Someone on your network has tried a lot of codes. Wait ten minutes, then open the link again." : "Certificates aren't switched on yet, so this page can't tell you whether that code is real."} Or ask us at <a href={`mailto:${site.email}`}>{site.email}</a>.
          </p>
        </div>
      </main>
    );
  }
  const { certificate: c } = answer;
  const story = storyWords(c);
  if (answer.state === "revoked") {
    return (
      <main id="main" className={`studio wrap ${styles.ask}`}>
        <MetalSlot shape="mark" className={styles.metal} />
        <div className={styles.plain}>
          <h1 className="t-hero">This one was taken back</h1>
          <p className="t-lead">It said that <b>{c.name}</b> {story}. {site.name} has taken it back, so it no longer counts.</p>
          <p className="t-lead">Is that a mistake? Write to <a href={`mailto:${site.email}?subject=${encodeURIComponent(`Certificate ${c.code}`)}`}>{site.email}</a>.</p>
          <ButtonLink href="/certificates" look="clear">Check another code</ButtonLink>
        </div>
      </main>
    );
  }
  return (
    <main id="main" className={`studio wrap ${styles.real}`}>
      <style>{print}</style>
      <header>
        <h1 className="t-hero">This is <span className="t-metal">real</span></h1>
        <p className="t-lead"><b>{c.name}</b> {story}. {site.name} issued this on {issuedWords(c)}. If the copy you were given says anything else, believe this page.</p>
      </header>
      <Sheet certificate={c} />
      <div className={styles.keep}>
        <SavePdf />
        {canDraw(c) && <a className={`${ui.button} ${ui.clear}`} href={`/certificates/${c.code}/picture`} download={`gfg-kiit-certificate-${c.code}.png`}>Download the picture</a>}
        <p>For the PDF, your browser opens its print window. Pick “Save as PDF” there. Got another one? <Link href="/certificates">Check its code</Link>.</p>
      </div>
    </main>
  );
}
