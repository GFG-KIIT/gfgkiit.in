import { revalidateTag } from "next/cache";
import { onWall, sameOrigin } from "@/lib/account";
import { readImage } from "@/lib/images";
import { allow, HOUR } from "@/lib/rate";
import { asMe, drawnFor, getMe, type Me, SOMEONE_ELSE } from "@/lib/session";
import { canStore, putFile, removeFile } from "@/lib/storage";
import { tags } from "@/lib/tags";

const say = (status: number, message: string, avatar?: string | null) => Response.json({ message, avatar }, { status, headers: { "Cache-Control": "private, no-store" } });

/** Points the person at their new picture, then clears the old one away. */
async function swap(me: Me, avatar: string | null) {
  // Read again and held, because two uploads at once would both clear the same old picture and leave one behind.
  const old = await asMe(async (tx) => {
    const [was] = await tx<{ avatar: string | null }[]>`select avatar from people where id = app.me() for update`;
    if (!was) throw new Error("no such person");
    await tx`update people set avatar = ${avatar} where id = app.me()`;
    return was.avatar;
  });
  if (old) await removeFile("avatars", old).catch(() => console.error("an old avatar was left behind"));
  if (me.status === "approved") revalidateTag(tags.people, { expire: 0 });
}

export async function POST(request: Request) {
  if (!sameOrigin(request.headers)) return say(403, "Not allowed.");
  const me = await getMe();
  if (!me) return say(401, "You’ve been signed out. Sign in again first.");
  if (!onWall(me)) return say(403, "Only members have a photo here, because it goes on the members wall.");
  if (!canStore()) return say(503, "Photos aren’t switched on yet.");
  if (Number(request.headers.get("content-length")) > 4_300_000) return say(413, "That picture is too big. Keep it under 4 MB.");
  if (!(await allow("avatar", me.personId, 20, HOUR))) return say(429, "That’s a lot of photos. Try again in an hour.");
  const data = await request.formData().catch(() => null);
  if (data && !drawnFor(me, data)) return say(409, SOMEONE_ELSE);
  const file = data?.get("photo");
  const image = file instanceof File ? await readImage(file, 640, true) : null;
  if (!image) return say(400, "We couldn’t read that picture. Try a JPG or a PNG.");
  let stored: string | undefined;
  try {
    stored = await putFile("avatars", image.name, image.bytes, image.type);
    await swap(me, stored);
  } catch {
    if (stored) await removeFile("avatars", stored).catch(() => {});
    return say(500, "The photo didn’t save. Try again.");
  }
  return say(200, "New photo saved.", stored);
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request.headers)) return say(403, "Not allowed.");
  const me = await getMe();
  if (!me) return say(401, "You’ve been signed out. Sign in again first.");
  if (!drawnFor(me, await request.formData().catch(() => new FormData()))) return say(409, SOMEONE_ELSE);
  try {
    await swap(me, null);
  } catch {
    return say(500, "The photo is still there. Try again.", me.avatar);
  }
  return say(200, "Photo removed.", null);
}
