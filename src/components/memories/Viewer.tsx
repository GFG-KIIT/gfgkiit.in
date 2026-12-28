"use client";

import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode, type TouchEvent } from "react";
import type { Photo } from "@/lib/content";
import { drop, puddle, sheet } from "./puddle";
import styles from "./viewer.module.css";

export type Shot = Photo & { /** Also the id of its place on the page. */ id: string };
/** `from` is which side the new picture pours in from; 0 means straight out of its own print. */
type View = { at: number; was: number | null; from: 1 | -1 | 0 };

const RADIUS = 28;
const POUR = "cubic-bezier(0.65, 0, 0.15, 1)";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const inAlbum = (id: string) => document.getElementById(id)?.querySelector<HTMLElement>("[data-print]");

/** Opens any `[data-photo]` button inside it: the print grows to fill the screen, and goes back when closed. The next one pours in as a drop. */
export function Viewer({ shots, album, children }: { shots: Shot[]; album: string; children: ReactNode }) {
  const [view, setView] = useState<View | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const old = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  /** The photo on screen, for whoever closes it. */
  const shown = useRef("");
  const shot = view && shots[view.at];

  const open = useCallback((id: string) => {
    const at = shots.findIndex((s) => s.id === id);
    if (at >= 0) setView({ at, was: null, from: 0 });
  }, [shots]);

  /** Between the print on the page and the frame in the dialog. */
  const flood = useCallback((id: string, back = false) => {
    const el = frame.current, source = inAlbum(id);
    if (!el || !source || calm()) return null;
    const a = source.getBoundingClientRect(), b = el.getBoundingClientRect();
    const small = { transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${a.width / b.width}, ${a.height / b.height})`, clipPath: sheet(b.width, b.height, 8) };
    const full = { transform: "none", clipPath: sheet(b.width, b.height, RADIUS) };
    return el.animate(back ? [full, small] : [small, full], { duration: back ? 420 : 720, easing: POUR, fill: back ? "forwards" : "none" });
  }, []);

  /** The way out, once the address no longer names a photo. */
  const pourBack = useCallback(async () => {
    const box = dialog.current;
    if (!box?.open) return;
    box.toggleAttribute("data-closing", true);
    // Going back, the browser returns the page to where it was. After browsing, it's brought to the photo they ended on instead.
    await new Promise(requestAnimationFrame);
    const target = document.getElementById(shown.current);
    const r = target?.getBoundingClientRect();
    if (r && (r.top < 0 || r.bottom > innerHeight)) target?.scrollIntoView({ block: "center", behavior: "instant" });
    await flood(shown.current, true)?.finished.catch(() => {});
    box.close();
  }, [flood]);

  // The address decides: a link such as /memories/relaython#photo-3 opens that one, and Back closes it.
  useEffect(() => {
    const read = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (shots.some((s) => s.id === id)) open(id);
      else pourBack();
    };
    read();
    window.addEventListener("popstate", read);
    const box = dialog.current;
    return () => {
      window.removeEventListener("popstate", read);
      box?.close();
    };
  }, [open, pourBack, shots]);

  useLayoutEffect(() => {
    const box = dialog.current;
    if (!view || !box) return;
    const id = shots[view.at].id;
    shown.current = id;
    if (!box.open) box.showModal();
    // One step of history for the whole visit, marked as ours, with the plain album always behind it.
    if (history.state?.photo) history.replaceState({ photo: true }, "", `#${id}`);
    else {
      if (location.hash) history.replaceState(null, "", location.pathname + location.search);
      history.pushState({ photo: true }, "", `#${id}`);
    }
    if (!view.from) flood(id);
    else if (frame.current && !calm()) {
      const { width, height } = frame.current.getBoundingClientRect();
      frame.current.animate({ clipPath: [drop(width, height, view.from), puddle(id), sheet(width, height, RADIUS)] }, { duration: 620, easing: POUR });
      old.current?.animate({ opacity: [1, 1, 0] }, { duration: 620 });
    }
  }, [view, shots, flood]);

  const closing = () => dialog.current?.hasAttribute("data-closing");
  const step = (by: 1 | -1) => !closing() && setView((v) => v && { at: (v.at + by + shots.length) % shots.length, was: v.at, from: by });

  /** Close is the Back button, so both leave the same history. A second press mustn't leave the album. */
  const close = () => {
    if (closing()) return;
    dialog.current?.toggleAttribute("data-closing", true);
    history.back();
  };
  const closed = () => {
    dialog.current?.removeAttribute("data-closing");
    frame.current?.getAnimations().forEach((a) => a.cancel());
    // The browser can close it by itself, on a second Escape.
    if (history.state?.photo) history.back();
    document.getElementById(shown.current)?.querySelector<HTMLElement>("[data-photo]")?.focus({ preventScroll: true });
    setView(null);
  };

  const onClick = (e: MouseEvent) => {
    const id = (e.target as Element).closest<HTMLElement>("[data-photo]")?.dataset.photo;
    if (id) open(id);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else return;
    e.preventDefault();
  };
  /** One finger on a photo that isn't zoomed in. A second finger is a pinch, and drops the swipe. */
  const onTouchStart = (e: TouchEvent) => {
    const zoomed = (window.visualViewport?.scale ?? 1) > 1.01;
    touch.current = e.touches.length > 1 || zoomed ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const from = touch.current, to = e.changedTouches[0];
    touch.current = null;
    if (!from) return;
    const x = to.clientX - from.x;
    if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(to.clientY - from.y)) step(x < 0 ? 1 : -1);
  };

  const picture = (s: Shot, ref: typeof frame, className = "") => (
    <div key={s.id} ref={ref} className={`${styles.frame} ${className}`} style={{ "--ratio": s.width / s.height } as CSSProperties}>
      <Image src={s.src} alt={s.alt} fill sizes="(max-width: 900px) 100vw, 74vw" loading="eager" />
    </div>
  );

  return (
    <div onClick={onClick}>
      {children}
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby="photo-title"
        data-lenis-prevent
        onKeyDown={onKey}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onCancel={(e) => { e.preventDefault(); close(); }}
        onClose={closed}
      >
        {view && shot && (
          <div className={styles.room}>
            <div className={styles.words} aria-live="polite">
              <h2 id="photo-title" className="t-title">{shot.caption ?? album}</h2>
              <p>{album}</p>
            </div>
            <div className={styles.stage}>
              {view.was !== null && view.was !== view.at && <div aria-hidden="true" className={styles.under}>{picture(shots[view.was], old)}</div>}
              {picture(shot, frame)}
            </div>
            <div className={styles.controls}>
              <button type="button" onClick={() => step(-1)} aria-label="Previous photo"><Arrow flip /></button>
              <button type="button" onClick={() => step(1)} aria-label="Next photo"><Arrow /></button>
              <span>{view.at + 1} of {shots.length}</span>
              <button type="button" onClick={close} className={styles.close}>Close</button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

function Arrow({ flip }: { flip?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M3.5 11h15M12.5 5l6 6-6 6" />
    </svg>
  );
}
