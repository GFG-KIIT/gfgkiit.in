import { notFound } from "next/navigation";
import { ActionForm, ButtonLink, ConfirmButton, InlineAction, Note, PageHead, Panel } from "@/components/dash";
import { addressOf, dateOf, findAlbum, openForPhotos } from "@/components/dash-photos/albums";
import { AlbumFields } from "@/components/dash-photos/AlbumFields";
import { AlbumRoom, type RoomPhoto } from "@/components/dash-photos/AlbumRoom";
import { asMe, requireRoom } from "@/lib/session";
import { canStore } from "@/lib/storage";
import { deleteAlbum, saveAlbum, showAlbum } from "../actions";

export const metadata = { title: "Album" };

export default async function AlbumPage({ params }: PageProps<"/dashboard/photos/[id]">) {
  const { id } = await params;
  await requireRoom("photos", `/dashboard/photos/${encodeURIComponent(id)}`);
  const { album, photos, words, over } = await asMe(async (tx) => {
    const album = await findAlbum(tx, id);
    const mine = album?.runs && album.albumId;
    return {
      album,
      photos: mine ? await tx<(RoomPhoto & { sort: number })[]>`select id, src, width, height, alt, coalesce(caption, '') as caption, hidden, sort from photos where album_id = ${mine} order by sort, created_at, id` : [],
      words: mine && !album.eventId ? (await tx<{ text: string[] }[]>`select text from albums where id = ${mine}`)[0]?.text : undefined,
      over: (await tx<{ over: boolean }[]>`select coalesce(${album?.endsAt ?? null}::timestamptz <= now(), true) as over`)[0].over,
    };
  });
  if (!album?.runs) notFound();

  const onSite = album.published && album.state !== "draft";
  return (
    <>
      <PageHead
        back={{ href: "/dashboard/photos", label: "photos" }}
        title={album.title}
        line={[dateOf(album), album.place].filter(Boolean).join(", ")}
        actions={onSite && over && photos.length > 0 && <ButtonLink look="clear" href={addressOf(album)}>See it on the site</ButtonLink>}
      />
      {!album.published && <Note>This album is off the site. Only the team sees it here.</Note>}
      {album.published && album.state === "published" && !over && <Note>This event isn&apos;t over yet. Its album goes on the site once it is.</Note>}
      <AlbumRoom
        album={(album.eventId ?? album.albumId)!}
        albumId={album.albumId}
        photos={photos.map((p) => ({ id: p.id, src: p.src, width: p.width, height: p.height, alt: p.alt, caption: p.caption, hidden: p.hidden }))}
        next={Math.max(-1, ...photos.map((p) => p.sort)) + 1}
        blocked={
          album.state === "draft" ? "This event is still a draft. Publish it, and you can add its photos."
          : !openForPhotos(album) ? "This event was cancelled, so it takes no new photos."
          : !canStore() ? "Photos can't be added yet, because there's nowhere to keep them. Whoever runs the hosting needs to set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY. Everything else here works."
          : undefined
        }
      >
        {album.albumId && (
          <Panel title="The album itself" line={album.eventId ? "Its title, date and words come from the event. Change them there." : undefined}>
            {words && (
              <ActionForm action={saveAlbum} submit="Save the words" fields={{ id: album.albumId }} defaults={{ title: album.title, date: album.dateLabel, place: album.place, text: words, published: album.published }}>
                <AlbumFields />
              </ActionForm>
            )}
            {album.eventId ? (
              <div><InlineAction action={showAlbum} fields={{ id: album.albumId, show: album.published ? "no" : "yes" }}>{album.published ? "Take the whole album off the site" : "Put the album on the site"}</InlineAction></div>
            ) : (
              <div><ConfirmButton action={deleteAlbum} fields={{ id: album.albumId }} small label="Delete the album" title={`Delete ${album.title}?`} what={`The album${photos.length ? ` and its ${photos.length} ${photos.length === 1 ? "photo" : "photos"}` : ""} will be gone for everyone. This can't be undone.`} confirm="Delete the album" keep="Keep it" /></div>
            )}
          </Panel>
        )}
      </AlbumRoom>
    </>
  );
}
