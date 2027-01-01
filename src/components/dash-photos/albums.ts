import "server-only";
import { formatWhen } from "@/lib/content";
import type { Tx } from "@/lib/db";

/** One event or standalone album, as the person asking may see it. An event has no album row until its first photo. */
export type AlbumRow = {
  eventId: string | null;
  albumId: string | null;
  title: string;
  slug: string;
  startsAt: Date | null;
  endsAt: Date | null;
  precision: "start" | "day" | "month" | "year" | null;
  dateLabel: string | null;
  place: string | null;
  state: "draft" | "published" | "cancelled";
  /** The album itself is switched on. */
  published: boolean;
  /** This person may change it. */
  runs: boolean;
  createdAt: Date;
};
const everything = (tx: Tx) => tx`
  select e.id as "eventId", a.id as "albumId", e.title, e.slug, e.starts_at as "startsAt", e.ends_at as "endsAt", e.precision, null::text as "dateLabel", e.venue as place, e.state,
    coalesce(a.published, true) as published, app.runs_event(e.id) as runs, e.starts_at as "createdAt"
  from events e left join albums a on a.event_id = e.id
  union all
  select null::uuid, a.id, a.title, a.slug, null::timestamptz, null::timestamptz, null::text, a.date_label, a.place, 'published'::event_state, a.published, app.at_least('core'), a.created_at
  from albums a where a.event_id is null`;

export type ListRow = AlbumRow & { count: number; hidden: number; unsaid: number; cover: string | null };
/** Drafts and cancelled events are left out unless they already have photos. */
export const listAlbums = (tx: Tx) => tx<ListRow[]>`
  select x.*, coalesce(p.count, 0) as count, coalesce(p.hidden, 0) as hidden, coalesce(p.unsaid, 0) as unsaid, p.cover
  from (${everything(tx)}) x left join lateral (
    select count(*)::int as count, (count(*) filter (where hidden))::int as hidden, (count(*) filter (where alt = '' and not hidden))::int as unsaid,
      (array_agg(src order by sort, created_at, id) filter (where not hidden))[1] as cover
    from photos where album_id = x."albumId") p on true
  where x.state = 'published' or p.count > 0
  order by x."createdAt" desc`;

/** `key` is an event's or album's id, or its address on the site. */
export async function findAlbum(tx: Tx, key: string): Promise<AlbumRow | undefined> {
  const [row] = await tx<AlbumRow[]>`
    select * from (${everything(tx)}) x where x."eventId"::text = ${key} or x."albumId"::text = ${key} or x.slug = ${key}
    order by x."eventId" is null limit 1`;
  return row;
}

export const openForPhotos = (album: AlbumRow) => album.runs && album.state === "published";
/** "8 September 2024", or whatever words a standalone album was given. */
export const dateOf = (album: AlbumRow) =>
  album.startsAt && album.endsAt ? formatWhen({ startsAt: album.startsAt.toISOString(), endsAt: album.endsAt.toISOString(), precision: album.precision ?? undefined }) : album.dateLabel;
/** What the public site calls it. */
export const addressOf = (album: { slug: string }) => `/memories/${album.slug}`;
/** The dashboard uses ids, so no album's name can clash with a page such as /new. */
export const roomOf = (album: { eventId: string | null; albumId: string | null }) => `/dashboard/photos/${album.eventId ?? album.albumId}`;
