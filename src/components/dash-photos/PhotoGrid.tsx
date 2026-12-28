"use client";
import { ArrowLeft, ArrowRight, GripVertical } from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { RoomPhoto } from "./AlbumRoom";
import styles from "./photos.module.css";

const moved = (ids: string[], id: string, to: number) => {
  const rest = ids.filter((i) => i !== id);
  rest.splice(to, 0, id);
  return rest;
};

/** The album as a wall of small prints. Drag with a mouse anywhere, with a finger by the grip, or use the arrows. */
export function PhotoGrid({ photos, cover, onOpen, onOrder }: { photos: RoomPhoto[]; cover?: string; onOpen: (id: string) => void; onOrder: (ids: string[], wait?: number) => void }) {
  const ids = photos.map((p) => p.id);
  const [drag, setDrag] = useState<{ id: string; ids: string[] } | null>(null);
  const [told, setTold] = useState("");
  const ghost = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const stop = useRef<(() => void) | null>(null);
  const justDragged = useRef(false);
  const refocus = useRef<{ id: string; by: number } | null>(null);
  useEffect(() => () => stop.current?.(), []);
  // Moving a print moves its buttons in the page, and browsers drop the focus when that happens.
  useEffect(() => {
    if (!refocus.current) return;
    const { id, by } = refocus.current;
    refocus.current = null;
    list.current?.querySelector<HTMLElement>(`[data-photo="${id}"] [data-by="${by}"]`)?.focus();
  });

  const nudge = (id: string, by: 1 | -1) => {
    const to = ids.indexOf(id) + by;
    if (to < 0 || to >= ids.length) return;
    refocus.current = { id, by };
    setTold(`Now photo ${to + 1} of ${ids.length}.`);
    onOrder(moved(ids, id, to), 700);
  };

  const grab = (e: PointerEvent, id: string) => {
    if (e.button !== 0 || !e.isPrimary || ids.length < 2) return;
    const from = { x: e.clientX, y: e.clientY }, pointer = e.pointerId;
    let now = from, live: string[] | null = null, frame = 0;
    const follow = () => {
      frame = requestAnimationFrame(follow);
      const edge = now.y < 90 ? now.y - 90 : now.y > innerHeight - 110 ? now.y - innerHeight + 110 : 0;
      if (edge) window.scrollBy({ top: edge / 6, behavior: "instant" });
      if (ghost.current) ghost.current.style.transform = `translate(${now.x}px, ${now.y}px)`;
      const under = document.elementFromPoint(now.x, now.y)?.closest<HTMLElement>("[data-photo]")?.dataset.photo;
      if (!live || !under || under === id) return;
      live = moved(live, id, live.indexOf(under));
      setDrag({ id, ids: live });
    };
    const move = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== pointer) return;
      now = { x: m.clientX, y: m.clientY };
      if (live || Math.hypot(now.x - from.x, now.y - from.y) < 6) return;
      live = ids;
      setDrag({ id, ids });
      follow();
    };
    const end = (keep: boolean) => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", escape);
      stop.current = null;
      if (!live) return;
      // The click that follows a drag must not open the photo.
      justDragged.current = true;
      setTimeout(() => { justDragged.current = false; });
      setDrag(null);
      if (keep && live.some((other, i) => other !== ids[i])) {
        setTold(`Now photo ${live.indexOf(id) + 1} of ${ids.length}.`);
        onOrder(live);
      }
    };
    const up = (m: globalThis.PointerEvent) => { if (m.pointerId === pointer) end(true); };
    const cancel = (m: globalThis.PointerEvent) => { if (m.pointerId === pointer) end(false); };
    const escape = (k: KeyboardEvent) => { if (k.key === "Escape") end(false); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", escape);
    stop.current = () => end(false);
  };

  const held = drag && photos.find((p) => p.id === drag.id);
  return (
    <>
      <ul ref={list} role="list" className={styles.grid} data-dragging={drag ? "" : undefined}>
        {photos.map((p, i) => {
          const place = drag ? drag.ids.indexOf(p.id) : i;
          const name = p.alt || `Photo ${i + 1}`;
          const marks = [p.id === cover && "Cover", p.hidden && "Hidden", !p.alt && !p.hidden && "No description"].filter(Boolean).join(", ").replace(", No", ", no");
          return (
            // While dragging, only the look moves. Moving the element itself would let go of the finger.
            <li key={p.id} data-photo={p.id} data-held={drag?.id === p.id || undefined} data-hidden={p.hidden || undefined} style={drag ? { order: place } : undefined}>
              <button type="button" className={styles.print} onClick={() => !justDragged.current && onOpen(p.id)} onPointerDown={(e) => e.pointerType === "mouse" && grab(e, p.id)}>
                <Image src={p.src} alt="" fill sizes="(max-width: 599px) 46vw, 220px" draggable={false} />
                <span className="sr-only">Open photo {i + 1}{p.alt && `: ${p.alt}`}</span>
                {marks && <span className={styles.marks}>{marks}</span>}
              </button>
              {photos.length > 1 && (
                <div className={styles.moves}>
                  <button type="button" data-by={-1} aria-disabled={i === 0 || undefined} onClick={() => nudge(p.id, -1)}><ArrowLeft size={18} aria-hidden="true" /><span className="sr-only">Move earlier: {name}</span></button>
                  <span className={styles.grip} aria-hidden="true" onPointerDown={(e) => grab(e, p.id)}><GripVertical size={18} /></span>
                  <button type="button" data-by={1} aria-disabled={i === photos.length - 1 || undefined} onClick={() => nudge(p.id, 1)}><ArrowRight size={18} aria-hidden="true" /><span className="sr-only">Move later: {name}</span></button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status" className="sr-only">{told}</p>
      {held && <div ref={ghost} className={styles.ghost} aria-hidden="true"><Image src={held.src} alt="" fill sizes="220px" /></div>}
    </>
  );
}
