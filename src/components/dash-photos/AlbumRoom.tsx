"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { startTransition, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button, Empty, Note, Panel, Stack, say } from "@/components/dash";
import { saveOrder } from "@/app/dashboard/photos/actions";
import { PhotoEditor } from "./PhotoEditor";
import { PhotoGrid } from "./PhotoGrid";
import { Uploader } from "./Uploader";
import styles from "./photos.module.css";

export type RoomPhoto = { id: string; src: string; width: number; height: number; alt: string; caption: string; hidden: boolean };

/** The order chosen here, plus anything that has arrived since. */
const arrange = (photos: RoomPhoto[], ids: string[]) => {
  const place = new Map(ids.map((id, i) => [id, i]));
  return photos.map((p, i) => ({ p, at: place.get(p.id) ?? ids.length + i })).sort((a, b) => a.at - b.at).map(({ p }) => p);
};

/** Reads the address itself. useSearchParams waits for whatever is still saving, and a photo has to open at once. */
const MOVED = "gfg-photo-opened";
const watch = (changed: () => void) => {
  const names = ["popstate", MOVED];
  names.forEach((name) => window.addEventListener(name, changed));
  return () => names.forEach((name) => window.removeEventListener(name, changed));
};
const inAddress = () => new URLSearchParams(window.location.search).get("photo");
const goTo = (how: "pushState" | "replaceState", url: string) => {
  window.history[how](null, "", url);
  window.dispatchEvent(new Event(MOVED));
};

/** One album: add, put in order, describe. A photo opens at ?photo=, so the phone's back button closes it. */
export function AlbumRoom({ album, albumId, photos, next, blocked, children }: { /** The event's id, or the album's when it has no event. */ album: string; albumId: string | null; photos: RoomPhoto[]; next: number; /** Why no photos can be added. */ blocked?: string; children?: ReactNode }) {
  const path = usePathname();
  const first = useSearchParams().get("photo");
  const asked = useSyncExternalStore(watch, inAddress, () => first);
  const [ids, setIds] = useState<string[]>([]);
  const pushed = useRef(false);
  const last = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const waiting = useRef<(() => void) | null>(null);

  const shown = arrange(photos, ids);
  const at = shown.findIndex((p) => p.id === asked);
  const cover = shown.find((p) => !p.hidden)?.id;
  const unsaid = shown.filter((p) => !p.alt && !p.hidden);

  const open = (id: string) => {
    pushed.current = true;
    goTo("pushState", `${path}?photo=${id}`);
  };
  const step = (id: string) => goTo("replaceState", `${path}?photo=${id}`);
  const close = () => {
    if (pushed.current) window.history.back();
    else goTo("replaceState", path);
    pushed.current = false;
  };
  // Coming back from a photo puts the focus where it was.
  useEffect(() => {
    if (asked) last.current = asked;
    else if (last.current) {
      document.querySelector<HTMLElement>(`[data-photo="${last.current}"] button`)?.focus();
      last.current = null;
    }
  }, [asked]);

  const order = (to: string[], wait = 0) => {
    if (!albumId) return;
    setIds(to);
    clearTimeout(timer.current);
    waiting.current = () => {
      waiting.current = null;
      startTransition(async () => {
        const result = await saveOrder(albumId, to).catch(() => null);
        if (waiting.current) return; // a newer order is on its way
        if (result?.status === "ok") return say(result.message!);
        setIds([]);
        say(result?.message ?? "The new order didn't save, so it's back to how it was. Try again.", "bad");
      });
    };
    timer.current = setTimeout(() => waiting.current?.(), wait);
  };
  // Leaving within that short wait still saves.
  useEffect(() => () => {
    clearTimeout(timer.current);
    waiting.current?.();
  }, []);

  const photo = shown[at];
  return (
    <>
      {photo && (
        <PhotoEditor
          key={photo.id}
          photo={photo}
          at={at}
          total={shown.length}
          cover={photo.id === cover}
          before={shown[at - 1]?.id}
          after={shown[at + 1]?.id}
          onStep={step}
          onClose={close}
          onCover={() => order([photo.id, ...shown.filter((p) => p !== photo).map((p) => p.id)])}
        />
      )}
      {/* Kept in the page while a photo is open, so photos on their way keep going. */}
      <div hidden={Boolean(photo)}>
        <Stack>
          {blocked ? <Note>{blocked}</Note> : <Uploader album={album} next={next} />}
          <Panel
            title={shown.length ? `${shown.length} ${shown.length === 1 ? "photo" : "photos"}` : undefined}
            line={shown.length > 1 ? "The first one is the cover. Drag to change the order, or use the arrows. Pick a photo to describe, hide or delete it." : undefined}
          >
            {unsaid.length > 0 && (
              <div className={styles.nudge}>
                <p>{unsaid.length === 1 ? "1 photo has" : `${unsaid.length} photos have`} no description, so a screen reader can&apos;t say what&apos;s in {unsaid.length === 1 ? "it" : "them"}.</p>
                <Button look="clear" onClick={() => open(unsaid[0].id)}>{unsaid.length === 1 ? "Describe it" : "Describe them"}</Button>
              </div>
            )}
            {shown.length ? <PhotoGrid photos={shown} cover={cover} onOpen={open} onOrder={order} /> : <Empty title="No photos yet">{blocked ? "They show up here once some are added." : "The first one you add becomes the cover."}</Empty>}
          </Panel>
          {children}
        </Stack>
      </div>
    </>
  );
}
