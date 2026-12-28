"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef, useState } from "react";
import { MetalSlot } from "@/components/metal/MetalSlot";
import type { Domain } from "@/lib/content";
import styles from "./domains.module.css";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/** A wheel of names. The metal takes the shape of whichever one is in the middle. */
export function DomainPicker({ domains }: { domains: Domain[] }) {
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const trigger = useRef<ScrollTrigger | null>(null);
  const [at, setAt] = useState(0);
  const last = domains.length - 1;

  useGSAP(
    () => {
      const items = [...list.current!.children] as HTMLElement[];
      const move = gsap.quickTo(list.current, "y", { duration: 0.6, ease: "power3.out" });
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const place = (i: number) => {
        const y = -(items[i].offsetTop + items[i].offsetHeight / 2);
        if (still) gsap.set(list.current, { y });
        else move(y);
      };
      trigger.current = ScrollTrigger.create({
        trigger: root.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          const i = Math.min(last, Math.floor(self.progress * (last + 0.999)));
          setAt(i);
          place(i);
        },
        onRefresh: (self) => place(Math.min(last, Math.floor(self.progress * (last + 0.999)))),
      });
      root.current!.dataset.live = "";
      place(0);
    },
    { scope: root },
  );

  const choose = (i: number) => {
    const t = trigger.current;
    if (t) window.scrollTo({ top: t.start + ((i + 0.5) / (last + 1)) * (t.end - t.start), behavior: "smooth" });
  };

  return (
    <section ref={root} className={styles.domains} id="domains" aria-labelledby="domains-title">
      <div className={styles.pin}>
        <header className={styles.title}>
          <h2 id="domains-title" className="t-title">
            Pick your shape
          </h2>
          <p>{domains.length} domains. Start with one, change your mind later.</p>
        </header>
        <MetalSlot shape={domains[at].slug} className={styles.metal} />
        <div className={styles.window}>
          <ul ref={list}>
            {domains.map((d, i) => (
              <li key={d.slug} data-on={i === at || undefined} style={{ "--away": Math.min(4, Math.abs(i - at)) } as React.CSSProperties}>
                <h3>
                  <button type="button" onClick={() => choose(i)} onFocus={(e) => e.currentTarget.matches(":focus-visible") && choose(i)} aria-current={i === at || undefined}>
                    {d.name}
                  </button>
                </h3>
                <div className={styles.more}>
                  <div>
                    <p>{d.line}</p>
                    <p>First month: {d.firstBuild.charAt(0).toLowerCase() + d.firstBuild.slice(1)}.</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
