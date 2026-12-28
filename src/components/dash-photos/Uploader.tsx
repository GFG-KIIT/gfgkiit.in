"use client";
import { FolderOpen, ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { Button, Panel } from "@/components/dash";
import { PICTURES, dropped, idFor, isHeic, isPicture, send, smaller } from "./files";
import styles from "./photos.module.css";

type Item = { id: string; file: File; name: string; at: number; state: "waiting" | "shrinking" | "sending" | "done" | "failed" | "never"; part: number; already?: boolean; why?: string };
const TOGETHER = 2;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Sends photos one at a time, two in flight. Each is saved on its own, so whatever happens, the finished ones stay. */
export function Uploader({ album, next }: { album: string; /** The place in the album where new photos start. */ next: number }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [left, setLeft] = useState({ twice: 0, other: 0 });
  const [over, setOver] = useState(false);
  const line = useRef<Item[]>([]);
  const running = useRef(0);
  const place = useRef(0);
  const pick = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);

  const count = (...states: Item["state"][]) => items.filter((i) => states.includes(i.state)).length;
  const done = count("done"), already = items.filter((i) => i.already).length, failed = count("failed"), never = count("never");
  const busy = count("waiting", "shrinking", "sending") > 0;

  useEffect(() => {
    if (!busy) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    // A phone that locks its screen stops sending.
    const lock = navigator.wakeLock?.request("screen").catch(() => null);
    return () => {
      window.removeEventListener("beforeunload", stay);
      void lock?.then((l) => l?.release());
    };
  }, [busy]);
  // A photo dropped beside the box would otherwise open in place of this page.
  useEffect(() => {
    const stop = (e: globalThis.DragEvent) => { if (e.dataTransfer?.types.includes("Files")) e.preventDefault(); };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  const mark = (id: string, change: Partial<Item>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...change } : i)));

  async function work(item: Item) {
    mark(item.id, { state: "shrinking", part: 0, why: undefined });
    let photo: File;
    try {
      photo = await smaller(item.file);
    } catch {
      return mark(item.id, {
        state: "never",
        why: isHeic(item.file) ? "This is an iPhone HEIC photo, and this browser can't open those. Save it as a JPEG, or add it from the iPhone itself." : "This browser can't open it. Save it as a JPEG and add it again.",
      });
    }
    mark(item.id, { state: "sending" });
    const answer = await send({ album, id: item.id, at: String(item.at), photo }, (part) => mark(item.id, { part }));
    mark(item.id, answer.ok ? { state: "done", already: answer.already } : { state: "failed", why: answer.message });
  }
  function pump() {
    while (running.current < TOGETHER && line.current.length) {
      const item = line.current.shift()!;
      running.current++;
      void work(item).finally(() => {
        running.current--;
        pump();
        if (!running.current && !line.current.length) router.refresh();
      });
    }
  }
  async function add(files: File[]) {
    const pictures = files.filter(isPicture).sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, "en", { numeric: true }));
    const ids = await Promise.all(pictures.map((f) => idFor(f, album)));
    place.current = Math.max(place.current, next);
    const fresh = pictures.flatMap((file, i): Item[] =>
      ids.indexOf(ids[i]) === i ? [{ id: ids[i], file, name: file.name, at: place.current + i, state: "waiting", part: 0 }] : []);
    place.current += pictures.length;
    // Something already on its way isn't started again. Something finished may have been deleted since, so it is.
    const moving = new Set(items.filter((i) => ["waiting", "shrinking", "sending"].includes(i.state)).map((i) => i.id));
    const start = fresh.filter((i) => !moving.has(i.id));
    setLeft({ twice: pictures.length - start.length, other: files.length - pictures.length });
    setItems((all) => [...(busy ? all.filter((i) => !start.some((s) => s.id === i.id)) : all.filter((i) => i.state === "failed" && !start.some((s) => s.id === i.id))), ...start]);
    line.current.push(...start);
    pump();
  }
  const retry = (which: Item[]) => {
    const again = which.map((i): Item => ({ ...i, state: "waiting", part: 0, why: undefined }));
    setItems((all) => all.map((i) => again.find((a) => a.id === i.id) ?? i));
    line.current.push(...again);
    pump();
  };
  const chosen = (e: ChangeEvent<HTMLInputElement>) => {
    void add(Array.from(e.target.files ?? []));
    e.target.value = "";
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void dropped(e.dataTransfer).then(add);
  };

  const total = items.length - never;
  const part = items.reduce((sum, i) => sum + (i.state === "done" ? 1 : i.state === "sending" ? i.part * 0.9 : 0), 0) / Math.max(1, total);
  const shown = items.filter((i) => i.state !== "done" && i.state !== "waiting").sort((a, b) => Number(b.state === "failed" || b.state === "never") - Number(a.state === "failed" || a.state === "never"));
  const added = done - already;
  const summary = busy ? "" : [
    added > 0 && `${plural(added, "photo is", "photos are")} in the album.`,
    already > 0 && `${plural(already, "was", "were")} there already.`,
    failed > 0 && `${plural(failed, "photo", "photos")} didn't make it.`,
    never > 0 && `${plural(never, "photo", "photos")} couldn't be opened here.`,
    left.twice > 0 && `${plural(left.twice, "copy", "copies")} left out.`,
    left.other > 0 && `${plural(left.other, "file wasn't a photo", "files weren't photos")}, so left out.`,
  ].filter(Boolean).join(" ");

  return (
    <Panel>
      <div className={styles.drop} data-over={over || undefined} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }} onDrop={drop}>
        <h2>Add photos</h2>
        <p className={styles.dropLine}>Drop a folder here, or pick as many as you like. We make them smaller and take out where they were taken.</p>
        <p className={styles.tapLine}>Pick as many as you like. We make them smaller before they&apos;re sent, and take out where they were taken.</p>
        <div className={styles.pickers}>
          <Button onClick={() => pick.current?.click()}><ImagePlus size={20} aria-hidden="true" />Choose photos</Button>
          <Button look="clear" className={styles.folder} onClick={() => folder.current?.click()}><FolderOpen size={20} aria-hidden="true" />Choose a folder</Button>
        </div>
        <input ref={pick} type="file" accept={PICTURES} multiple hidden aria-label="Choose photos" onChange={chosen} />
        <input ref={folder} type="file" multiple hidden aria-label="Choose a folder" onChange={chosen} {...{ webkitdirectory: "" }} />
      </div>
      {busy && (
        <div className={styles.progress}>
          <p><strong>{done} of {total}</strong> in. Keep this page open.</p>
          <progress value={part} max={1} aria-label="Photos sent" />
        </div>
      )}
      <p role="status" className={styles.summary} data-bad={failed + never > 0 || undefined}>{summary}</p>
      {shown.length > 0 && (
        <ul className={styles.sending}>
          {shown.map((i) => (
            <li key={i.id} data-bad={i.why ? "" : undefined}>
              <strong>{i.name}</strong>
              <span>{i.why ?? (i.state === "shrinking" ? "Making it smaller" : i.part < 1 ? `Sending, ${Math.round(i.part * 100)}%` : "Saving")}</span>
              {i.state === "failed" && <Button look="clear" small onClick={() => retry([i])}>Retry<span className="sr-only">: {i.name}</span></Button>}
            </li>
          ))}
        </ul>
      )}
      {failed > 1 && <div><Button look="clear" onClick={() => retry(items.filter((i) => i.state === "failed"))}>Retry all {failed}</Button></div>}
    </Panel>
  );
}
