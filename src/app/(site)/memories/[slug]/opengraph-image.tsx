import { cacheLife, cacheTag } from "next/cache";
import { getAlbums } from "@/lib/content-db";
import { contentType, size, socialCard } from "@/lib/social-card";
import { tags } from "@/lib/tags";

export const alt = "The album's name and date beside two picture frames in chrome and green glass";
export { contentType, size };

async function find(slug: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.albums, tags.events);
  return (await getAlbums(Date.now())).find((a) => a.slug === slug);
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const album = await find((await params).slug);
  if (!album) return new Response(null, { status: 404 });
  return socialCard({ shape: "frames", title: album.title, lines: [album.date, album.place] });
}
