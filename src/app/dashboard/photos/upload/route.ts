import { revalidateTag } from "next/cache";
import { findAlbum, openForPhotos, type AlbumRow } from "@/components/dash-photos/albums";
import { mayEnter } from "@/lib/access";
import { reason, type Tx } from "@/lib/db";
import { readImage } from "@/lib/images";
import { asMe, getMe } from "@/lib/session";
import { canStore, putFile, removeFile } from "@/lib/storage";
import { tags } from "@/lib/tags";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const no = (status: number, message: string) => Response.json({ message }, { status });

/** Takes one photo. Its id is made from the photo itself, so the same one sent twice, after a lost answer or a reload, is only kept once. */
export async function POST(request: Request) {
  if ((request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin") return no(403, "Photos can only be added from the dashboard.");
  const me = await getMe();
  if (!me) return no(401, "You've been signed out. Sign in again in another tab, then retry.");
  if (!mayEnter(me, "photos")) return no(403, "Only whoever runs the event can add photos.");
  if (!canStore()) return no(503, "There's nowhere to keep photos yet: storage isn't set up.");
  if (Number(request.headers.get("content-length")) > 4_400_000) return no(413, "It's still too big after shrinking. Send a smaller copy.");

  const data = await request.formData().catch(() => null);
  const file = data?.get("photo"), id = String(data?.get("id")), key = String(data?.get("album")), at = Number(data?.get("at"));
  if (!(file instanceof File) || !uuid.test(id) || !uuid.test(key) || !Number.isInteger(at) || at < 0 || at > 100_000) return no(400, "That didn't arrive whole. Try again.");

  let stored = "";
  try {
    const album = await asMe((tx) => findAlbum(tx, key));
    if (!album || !openForPhotos(album)) return no(403, "This album isn't open for photos from you.");
    if (album.albumId && (await asMe((tx) => tx`select from photos where id = ${id} and album_id = ${album.albumId}`)).length) return Response.json({ id, already: true });

    const image = await readImage(file, 2000);
    if (!image) return no(422, "That file isn't a picture we can open.");
    const albumId = album.albumId ?? await asMe((tx) => startAlbum(tx, album));
    stored = await putFile("photos", `${albumId}/${image.name}`, image.bytes, image.type);
    await asMe((tx) => tx`insert into photos (id, album_id, src, width, height, sort, added_by) values (${id}, ${albumId}, ${stored}, ${image.width}, ${image.height}, ${at}, ${me.personId})`);
  } catch (error) {
    if (stored) await removeFile("photos", stored).catch(() => console.error("A photo's file was left behind in storage."));
    // The first try got through after all, and this one overtook its answer.
    if (reason(error) === "duplicate") return Response.json({ id, already: true });
    if (reason(error) === "not_allowed") return no(403, "This album isn't open for photos from you.");
    return no(500, "It didn't save. Try again.");
  }
  // Not "max": that would show the old album to the first person who looks, usually whoever just added these.
  revalidateTag(tags.albums, { expire: 0 });
  return Response.json({ id });
}

/** Two first photos can arrive together, so whoever comes second uses the first one's album. */
async function startAlbum(tx: Tx, { eventId, title, slug }: AlbumRow) {
  await tx`
    insert into albums (event_id, title, slug)
    values (${eventId}, ${title}, ${slug}::text || case when exists (select from albums where slug = ${slug} and event_id is distinct from ${eventId}) then '-event' else '' end)
    on conflict (event_id) do nothing`;
  const [album] = await tx<{ id: string }[]>`select id from albums where event_id = ${eventId}`;
  return album.id;
}
