"use client";

import type { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MetalSlot } from "@/components/metal/MetalSlot";
import type { Domain } from "@/lib/content";
import { onDesktop } from "@/lib/lite";
import styles from "./domains.module.css";

/** On a computer, a wheel of names: the metal takes the shape of whichever one is in the middle. On a phone, a list you scroll, each name beside its own shape (`pictures`). */
export function DomainPicker({ domains, pictures }: { domains: Domain[]; pictures: ReactNode[] }) {
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const trigger = useRef<ScrollTrigger | null>(null);
  const [at, setAt] = useState(0);
  const [live, setLive] = useState(false);
  const last = domains.length - 1;

  useEffect(() => {
    const section = root.current!;
    const undo = onDesktop(({ gsap, ScrollTrigger }) => {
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
      section.dataset.live = "";
      setLive(true);
      place(0);
      return () => { trigger.current = null; delete section.dataset.live; };
    });
    return undo;
  }, [last]);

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
                  {live ? <button type="button" onClick={() => choose(i)} onFocus={(e) => e.currentTarget.matches(":focus-visible") && choose(i)} aria-current={i === at || undefined}>
                    {d.name}
                  </button> : d.name}
                </h3>
                {pictures[i]}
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
