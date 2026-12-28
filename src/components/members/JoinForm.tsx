"use client";

import { useState } from "react";
import { ButtonLink, Field, SelectField } from "@/components/site/ui";
import type { Domain } from "@/lib/content";
import styles from "./join.module.css";
import { Pass } from "./Pass";

/** Something to play with. It makes no account and no member: /join says how that works. */
export function JoinForm({ domains, chapter }: { domains: Domain[]; chapter: string }) {
  const [typed, setTyped] = useState("");
  const [slug, setSlug] = useState(domains[0].slug);
  const domain = domains.find((d) => d.slug === slug)!;
  const name = typed.trim() || "You";

  return (
    <section id="join" className={`on-paper ${styles.join}`}>
      <div className={`wrap ${styles.grid}`}>
        <Pass name={name} line={domain.name} note={`First build: ${domain.firstBuild}`} label={`A preview of a ${chapter} pass for ${name}, ${domain.name}`} />
        <div className={styles.panel}>
          <h2 className="t-title">This one is blank. Try it on.</h2>
          <p className="t-lead">Type your name and it pours into the pass. The beads around it come from your letters, so nobody with another name gets the same ones.</p>
          <div className={styles.fields}>
            <Field label="First name" name="first-name" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={18} autoComplete="off" spellCheck={false} />
            <SelectField label="Domain" name="pass-domain" value={slug} onChange={(e) => setSlug(e.target.value as typeof slug)}>
              {domains.map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}
            </SelectField>
          </div>
          <p className={styles.note}>This is only a preview, and your name never leaves this page. Any KIIT account gets a real pass. To have your domain on it and hang on this wall you apply, and the lead of your domain or the president decides.</p>
          <ButtonLink href="/join">How to become a member</ButtonLink>
        </div>
      </div>
    </section>
  );
}
