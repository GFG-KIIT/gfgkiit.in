import type { MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { getAlbums, getUpcomingEvents } from "@/lib/content-db";
import { absolute, publicPages } from "@/lib/seo";
import { tags } from "@/lib/tags";

/** A finished event's page sends people to its album, so only the album is listed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");
  cacheTag(tags.events, tags.albums);
  const now = Date.now();
  const [events, albums] = await Promise.all([getUpcomingEvents(now), getAlbums(now)]);
  return [
    ...publicPages,
    ...events.map((e) => `/events/${e.slug}`),
    ...albums.map((a) => `/memories/${a.slug}`),
  ].map((path) => ({ url: absolute(path) }));
}
