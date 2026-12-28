import { shrink } from "@/lib/shrink";

/** What the picker offers. HEIC is left out on purpose: iPhones then hand over a JPEG by themselves. */
export const PICTURES = "image/jpeg,image/png,image/webp,image/avif";
const heic = /\.(heic|heif)$/i;
export const isHeic = (file: File) => heic.test(file.name) || /hei[cf]/.test(file.type);
/** Folders also hold videos, .DS_Store and Thumbs.db. */
export const isPicture = (file: File) => isHeic(file) || (file.type.startsWith("image/") && file.type !== "image/svg+xml");

const SENDS = 3_800_000;
/** Safari can't write WebP and quietly hands back a PNG, which can be over the server's 4 MB. JPEG brings it back down. */
export async function smaller(file: File, longest = 2000): Promise<File> {
  const made = await shrink(file, longest);
  if (made.type === "image/webp" || made.size < 900_000) return made;
  const bitmap = await createImageBitmap(made);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob || blob.size > SENDS) throw new Error("too big");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

/**
 * The photo's id, made from the photo itself. Adding the same folder again after a reload then adds only what is missing,
 * because the server already has the rest.
 */
export async function idFor(file: File, album: string): Promise<string> {
  let bytes = crypto.getRandomValues(new Uint8Array(32));
  // Browsers only offer hashing on https and localhost.
  if (crypto.subtle) bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", await new Blob([album, String(file.size), file.slice(0, 300_000)]).arrayBuffer()));
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join("-");
}

const whole = <T>(read: (done: (value: T) => void, fail: (error: unknown) => void) => void) => new Promise<T>(read);
async function open(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) return [await whole<File>((done, fail) => (entry as FileSystemFileEntry).file(done, fail))];
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const inside: FileSystemEntry[] = [];
  // A folder is handed over a hundred files at a time, until an empty answer.
  for (;;) {
    const some = await whole<FileSystemEntry[]>((done, fail) => reader.readEntries(done, fail));
    if (!some.length) break;
    inside.push(...some);
  }
  return (await Promise.all(inside.map(open))).flat();
}
/** Everything that was dropped, folders opened. Call it straight from the drop event: the list empties right after. */
export function dropped(data: DataTransfer): Promise<File[]> {
  const entries = Array.from(data.items).flatMap((item) => item.webkitGetAsEntry?.() ?? []);
  const files = Array.from(data.files);
  return entries.length ? Promise.all(entries.map(open)).then((lists) => lists.flat()) : Promise.resolve(files);
}

export type Answer = { ok: boolean; already?: boolean; message?: string };
/** XMLHttpRequest, because fetch can't say how much has gone up. */
export function send(fields: Record<string, string | File>, progress: (part: number) => void): Promise<Answer> {
  return new Promise((done) => {
    const body = new FormData();
    for (const [name, value] of Object.entries(fields)) body.set(name, value);
    const request = new XMLHttpRequest();
    request.open("POST", "/dashboard/photos/upload");
    request.timeout = 120_000;
    request.responseType = "json";
    request.upload.onprogress = (e) => progress(e.loaded / e.total);
    request.onload = () => {
      const answer = request.response as { already?: boolean; message?: string } | null;
      done({ ok: request.status === 200, already: answer?.already, message: answer?.message ?? "The server didn't take it. Try again." });
    };
    request.onerror = () => done({ ok: false, message: "The connection dropped. Try again when it's back." });
    request.ontimeout = () => done({ ok: false, message: "It took too long. Try again on better wifi." });
    request.send(body);
  });
}
