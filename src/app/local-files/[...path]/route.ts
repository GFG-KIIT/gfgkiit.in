import { wired } from "@/lib/env";
import { getFile, type Bucket } from "@/lib/storage";

/** The public buckets, and the only kinds of file we ever write to them. Bills are private and have their own door. */
const open: readonly Bucket[] = ["photos", "avatars"];
const types: Record<string, string> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", avif: "image/avif" };
const gone = () => new Response("Nothing here", { status: 404 });

/** Uploads on a copy running on your own computer. With real storage they have their own address, and this answers nothing. */
export async function GET(_: Request, { params }: RouteContext<"/local-files/[...path]">) {
  const [first, ...rest] = (await params).path;
  const bucket = open.find((b) => b === first);
  // Plain names only: nothing that starts with a dot, and no separators hiding inside a part.
  if (!wired.local() || !bucket || !rest.length || !rest.every((part) => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(part))) return gone();
  const type = types[rest[rest.length - 1].split(".").pop()!.toLowerCase()];
  const file = type && (await getFile(bucket, rest.join("/")));
  if (!file) return gone();
  return new Response(new Uint8Array(file), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
