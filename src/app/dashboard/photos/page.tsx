import Image from "next/image";
import { ButtonLink, DataTable, Empty, LinkTabs, PageHead, Pager, SearchBox, Status, Toolbar, oneParam, pageParam } from "@/components/dash";
import { addressOf, dateOf, listAlbums, openForPhotos, roomOf, type ListRow } from "@/components/dash-photos/albums";
import styles from "@/components/dash-photos/photos.module.css";
import { atLeast } from "@/lib/access";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Photos" };
const PER = 25;

export default async function PhotosPage({ searchParams }: PageProps<"/dashboard/photos">) {
  const me = await requireRoom("photos");
  const core = atLeast(me.access, "core");
  const params = await searchParams;
  const q = oneParam(params.q).toLowerCase(), show = oneParam(params.show), page = pageParam(params.page);
  // A chapter holds dozens of events, not thousands, so one read serves the tabs, the search and the order.
  const { rows: all, now } = await asMe(async (tx) => ({ rows: (await listAlbums(tx)).filter((a) => a.runs), now: (await tx<{ now: Date }[]>`select now()`)[0].now }));
  const job = (a: ListRow) => openForPhotos(a) && !a.count && (!a.startsAt || a.startsAt <= now);
  const early = (a: ListRow) => !a.count && a.startsAt !== null && a.startsAt > now;
  const rank = (a: ListRow) => (job(a) ? 0 : early(a) ? 2 : 1);
  const list = all
    .filter((a) => (show === "todo" ? job(a) : show === "done" ? a.count > 0 : true) && a.title.toLowerCase().includes(q))
    .sort((a, b) => rank(a) - rank(b));

  return (
    <>
      <PageHead
        title="Photos"
        line={core ? "Pick an event and add its photos. The ones still waiting come first." : "Pick one of your events and add its photos. The ones still waiting come first."}
        actions={core && <ButtonLink look="clear" href="/dashboard/photos/new">Add an album without an event</ButtonLink>}
      />
      <Toolbar>
        <LinkTabs label="Which albums" param="show" items={[{ value: "", label: "All" }, { value: "todo", label: "Need photos", count: all.filter(job).length }, { value: "done", label: "Have photos" }]} />
        <SearchBox label="Search albums" />
      </Toolbar>
      <DataTable
        caption="Events and albums"
        rows={list.slice((page - 1) * PER, page * PER)}
        rowKey={(a) => a.eventId ?? a.albumId!}
        href={(a) => (a.runs ? roomOf(a) : undefined)}
        columns={[
          {
            head: "Album",
            cell: (a) => (
              <span className={styles.name}>
                <span className={styles.cover}>{a.cover && <Image src={a.cover} alt="" fill sizes="72px" />}</span>
                {a.title}
              </span>
            ),
          },
          { head: "When", cell: (a) => dateOf(a), width: "24ch" },
          { head: "Photos", cell: (a) => (a.count ? `${a.count}${a.hidden ? `, ${a.hidden} hidden` : ""}` : null), align: "end" },
          {
            head: "State",
            phone: "beside",
            cell: (a) =>
              !a.published ? <Status>Off the site</Status>
              : early(a) ? <Status>Not started yet</Status>
              : job(a) ? <Status tone="waiting">Needs photos</Status>
              : a.unsaid && a.runs ? <Status tone="waiting">{a.unsaid === 1 ? "1 needs a description" : `${a.unsaid} need a description`}</Status>
              : a.count ? <Status tone="good">On the site</Status>
              : <Status>No photos yet</Status>,
          },
        ]}
        actions={(a) =>
          a.runs ? <ButtonLink look="clear" small href={roomOf(a)}>{a.count ? "Open" : "Add photos"}<span className="sr-only">: {a.title}</span></ButtonLink>
          : a.count && a.published ? <ButtonLink look="quiet" small href={addressOf(a)}>See it on the site<span className="sr-only">: {a.title}</span></ButtonLink>
          : null
        }
        empty={
          q || show === "done" ? <Empty title="No albums match that" action={<ButtonLink look="clear" href="/dashboard/photos">Show all albums</ButtonLink>}>Try fewer letters, or another tab.</Empty>
          : show === "todo" ? <Empty title="Nothing is waiting for photos">When one of your events is over, it shows up here.</Empty>
          : <Empty title="No albums yet">Publish an event first. Once it has started, add its photos here.</Empty>
        }
      />
      <Pager total={list.length} per={PER} />
    </>
  );
}
