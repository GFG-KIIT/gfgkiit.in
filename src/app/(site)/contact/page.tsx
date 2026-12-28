import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import { ContactForm } from "@/components/contact/ContactForm";
import styles from "@/components/contact/contact.module.css";
import { domains, site } from "@/lib/content";
import { getAlbums } from "@/lib/content-db";
import { botCheckKey } from "@/lib/turnstile";

export const metadata: Metadata = {
  title: "Contact",
  description: `Write to ${site.name} about joining, sponsoring, speaking or working together.`,
};

/** For "Take a photo down". Only albums that have photos in them. */
async function albumNames() {
  "use cache";
  cacheLife("hours");
  return (await getAlbums(Date.now())).filter((a) => a.photos.length).map(({ slug, title }) => ({ slug, title }));
}

export default async function ContactPage() {
  return (
    <main id="main" className={`studio ${styles.page}`}>
      <div className="wrap">
        <header className={styles.top}>
          <h1 className="t-hero">Skip the <span className={`t-metal ${styles.formal}`}>Respected Sir/Madam</span></h1>
          <p className="t-lead">Write to us the way you’d text a senior. Or mail <a href={`mailto:${site.email}`}>{site.email}</a>, that works too.</p>
        </header>
        <ContactForm email={site.email} domains={domains.map((d) => d.name)} albums={await albumNames()} botKey={botCheckKey()} />
      </div>
    </main>
  );
}
