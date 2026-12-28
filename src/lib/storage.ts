import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { wired } from "./env";

/** photos and avatars are public. bills and minutes are private: read them only through a route that checks who is asking. */
export type Bucket = "photos" | "avatars" | "bills" | "minutes";
const isPrivate = (bucket: Bucket) => bucket === "bills" || bucket === "minutes";
const root = resolve(process.cwd(), ".local-files");
const local = (bucket: Bucket, path: string) => {
  const full = resolve(join(root, bucket, path));
  if (!full.startsWith(join(root, bucket) + sep)) throw new Error("bad path");
  return full;
};
const remote = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false, autoRefreshToken: false } }).storage;

/** One white dot. Next's image optimizer goes on serving its old copy when the file behind it is missing, so a public picture that has to go is written over instead. */
const BLANK = Buffer.from("UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAUAmJaQAA3AA/vz0AAA=", "base64");

export const canStore = () => wired.storage() || wired.local();
/** Check permission before calling. Paths are made by the server, never taken from a file's own name. Returns the public address, or the path for a private bucket. */
export const putFile = (bucket: Bucket, path: string, bytes: Buffer, type: string) => write(bucket, path, bytes, type, false);
async function write(bucket: Bucket, path: string, bytes: Buffer, type: string, upsert: boolean): Promise<string> {
  if (wired.storage()) {
    // An hour, not a year: a picture someone wants gone mustn't linger in caches.
    const { error } = await remote().from(bucket).upload(path, bytes, { contentType: type, cacheControl: "3600", upsert });
    if (error) throw error;
    return isPrivate(bucket) ? path : remote().from(bucket).getPublicUrl(path).data.publicUrl;
  }
  if (!wired.local()) throw new Error("no storage");
  await mkdir(dirname(local(bucket, path)), { recursive: true });
  await writeFile(local(bucket, path), bytes);
  return isPrivate(bucket) ? path : `/local-files/${bucket}/${path}`;
}
export async function getFile(bucket: Bucket, path: string): Promise<Buffer | null> {
  if (wired.storage()) {
    const { data } = await remote().from(bucket).download(path);
    return data ? Buffer.from(await data.arrayBuffer()) : null;
  }
  if (!wired.local()) return null;
  return readFile(local(bucket, path)).catch(() => null);
}
/** Takes what putFile returned, and throws when the file is still there: someone who asked for a photo to go must not be told it's gone when it isn't. Any address that isn't exactly ours is left alone: files that ship with the site, and one somebody made up that ends in another person's file name. */
export async function removeFile(bucket: Bucket, stored: string) {
  const ours = isPrivate(bucket) ? "" : wired.storage() ? remote().from(bucket).getPublicUrl("").data.publicUrl : `/local-files/${bucket}/`;
  if (!stored.startsWith(ours)) return;
  const path = stored.slice(ours.length);
  if (!isPrivate(bucket)) return void (await write(bucket, path, BLANK, "image/webp", true));
  if (wired.storage()) {
    // Supabase answers with an error instead of throwing one.
    const { error } = await remote().from(bucket).remove([path]);
    if (error) throw error;
  } else if (wired.local()) await rm(local(bucket, path), { force: true });
}
