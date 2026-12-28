import { ActionForm, ButtonLink, PageHead, Panel } from "@/components/dash";
import { AlbumFields } from "@/components/dash-photos/AlbumFields";
import { requireAccess } from "@/lib/session";
import { addAlbum } from "../actions";

export const metadata = { title: "Add an album" };

export default async function NewAlbumPage() {
  await requireAccess("core", "/dashboard/photos/new");
  return (
    <>
      <PageHead back={{ href: "/dashboard/photos", label: "photos" }} title="Add an album without an event" line="For things that weren't an event, like meetings and trips. An event's album is made for you when you add its first photo." />
      <Panel>
        <ActionForm action={addAlbum} submit="Add the album" sending="Adding" defaults={{ published: true }} also={<ButtonLink look="quiet" href="/dashboard/photos">Cancel</ButtonLink>}>
          <AlbumFields />
        </ActionForm>
      </Panel>
    </>
  );
}
