"use client";
import { useState, type ReactNode } from "react";
import { MetalSlot } from "@/components/metal/MetalSlot";
import type { Domain } from "@/lib/content";
import s from "./join.module.css";

/** The names as pills. Pick one and the metal beside them pours into its shape. */
export function DomainPills({ domains, picked, onPick, error }: { domains: Domain[]; picked: string; onPick: (slug: string) => void; error?: string }) {
  const domain = domains.find((d) => d.slug === picked);
  return (
    <fieldset role="radiogroup" className={s.pills} aria-invalid={error ? true : undefined} aria-describedby={error ? "domain-error" : undefined}>
      <legend className="t-item">Which domain?</legend>
      {domains.map((d) => (
        <label key={d.slug}>
          <input type="radio" name="domain" value={d.slug} checked={picked === d.slug} onChange={() => onPick(d.slug)} required />
          <span>{d.name}</span>
        </label>
      ))}
      {error && <p id="domain-error" className={s.problem}>{error}</p>}
      <p className={s.about} aria-live="polite">{domain ? domain.line : "Pick one to see what it does."}</p>
    </fieldset>
  );
}

/** For someone who hasn’t signed in: look around first, then sign in to apply. */
export function Look({ domains, children }: { domains: Domain[]; children: ReactNode }) {
  const [picked, setPicked] = useState("");
  return (
    <div className={s.desk}>
      <div className={s.sheet}>
        <DomainPills domains={domains} picked={picked} onPick={setPicked} />
        {children}
      </div>
      <MetalSlot shape={domains.find((d) => d.slug === picked)?.slug ?? "steps"} className={s.metal} />
    </div>
  );
}
