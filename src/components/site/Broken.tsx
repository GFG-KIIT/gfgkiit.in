"use client";

import { type ComponentProps, useEffect } from "react";
import { MetalSlot } from "@/components/metal/MetalSlot";
import { Button, ButtonLink } from "@/components/site/ui";
import s from "./Broken.module.css";
import styles from "./NotFound.module.css";

/** Only what this page needs is imported: whatever broke may be in the shared content. */
export type Broke = { error: unknown; retry: () => void };
export function Broken({ error, retry, title, text, shape, back }: Broke & { title: string; text: string; shape: ComponentProps<typeof MetalSlot>["shape"]; back: { href: string; label: string } }) {
  useEffect(() => console.error(error), [error]);
  const code = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : "";
  return (
    <main id="main" className={`studio wrap ${styles.lost}`}>
      <MetalSlot shape={shape} className={styles.metal} />
      <div role="alert">
        <h1 className="t-hero">{title}</h1>
        <p className="t-lead">{text}</p>
        <div className={s.ways}>
          <Button type="button" onClick={() => retry()}>Try again</Button>
          <ButtonLink href={back.href} look="clear">{back.label}</ButtonLink>
        </div>
        <p className={s.code}>Still broken? <a href={`mailto:gfg.cse@kiit.ac.in?subject=${encodeURIComponent(`Broken page${code && `, code ${code}`}`)}`}>Tell us</a>{code && <> and mention the code <b>{code}</b></>}.</p>
      </div>
    </main>
  );
}
