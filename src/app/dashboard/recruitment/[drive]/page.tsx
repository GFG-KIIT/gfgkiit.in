import { ButtonLink, DataTable, Empty, LinkTabs, oneParam, Pager, pageParam, SearchBox, showDay, Toolbar } from "@/components/dash";
import { domainFrom, findDrive, listApplicants, shows, type Show } from "@/components/dash-recruitment/data";
import { base, DomainFilter, DriveHead, nameOf, notTheirs, scoreLine, StageStatus } from "@/components/dash-recruitment/parts";
import { nameOfDomain } from "@/components/join/words";
import { isTop } from "@/lib/access";
import { requireRoom } from "@/lib/session";

export const metadata = { title: "Applications" };
const PER = 50;

export default async function ApplicationsPage({ params, searchParams }: PageProps<"/dashboard/recruitment/[drive]">) {
  const { drive: slug } = await params;
  const me = await requireRoom("recruitment", `/dashboard/recruitment/${slug}`);
  const drive = await findDrive(slug);
  const search = await searchParams;
  const top = isTop(me.access);
  // Nobody can score once the results are out, so a finished drive opens on everyone and has nothing to read.
  const released = drive.state === "released", asked = shows.find((s) => s === oneParam(search.show)) ?? "";
  const show: Show = released && !asked ? "all" : asked, q = oneParam(search.q), domain = domainFrom(drive, oneParam(search.domain)), page = pageParam(search.page);
  const at = base(drive);

  // Only the president and vice president get this far with a draft.
  if (drive.state === "draft") return (
    <>
      <DriveHead drive={drive} me={me} />
      <Empty title="Still a draft" action={<ButtonLink href={`${at}/settings`}>Go to its settings</ButtonLink>}>Applications show up here once you open it.</Empty>
    </>
  );
  if (notTheirs(drive, me)) return (
    <>
      <DriveHead drive={drive} me={me} />
      <Empty title="Your domain isn’t in this drive">{me.domain ? `${nameOfDomain(me.domain)} isn’t taking people this time.` : "Your account has no domain yet."} The president can add it in the settings.</Empty>
    </>
  );

  const { rows, counts } = await listApplicants(drive.id, { show, domain, q }, PER, page);
  const total = { "": counts.unread, applied: counts.applied, interview: counts.interview, withdrawn: counts.withdrawn, all: counts.every }[show];
  const keep = domain ? `?domain=${domain}` : "";
  const empty: Record<Show, [string, string]> = {
    "": counts.every ? ["You’ve read everyone", "New applications show up here as they come in."] : ["No applications yet", "They show up here as they come in."],
    applied: ["Nobody is waiting at this stage", "Everyone has been invited, or nobody has applied yet."],
    interview: ["Nobody has been invited yet", "Invite people once you’ve read them. They pick their own time."],
    withdrawn: ["Nobody has withdrawn", "If someone does, they move here."],
    all: ["No applications yet", "They show up here as they come in."],
  };
  return (
    <>
      <DriveHead drive={drive} me={me} actions={<>
        {!released && counts.applied > 0 && <ButtonLink look="clear" href={`${at}/invite${keep}`}>Invite to interview</ButtonLink>}
        {rows.length > 0 && show === "" && <ButtonLink href={`${at}/read/${rows[0].id}${keep}`}>Read the first one</ButtonLink>}
      </>} />
      <Toolbar end={counts.every > 0 && <ButtonLink look="quiet" small href={`${at}/download`} prefetch={false} download>Download all (CSV)</ButtonLink>}>
        <LinkTabs label="Which applications" param="show" items={[
          released ? { value: "", label: "All", count: counts.every } : { value: "", label: "To read", count: counts.unread },
          { value: "applied", label: "Applied", count: counts.applied },
          { value: "interview", label: "Invited", count: counts.interview },
          { value: "withdrawn", label: "Withdrawn", count: counts.withdrawn },
          ...(released ? [] : [{ value: "all", label: "All", count: counts.every }]),
        ]} />
        <DomainFilter drive={drive} me={me} />
        <SearchBox label="Search by name" />
      </Toolbar>
      <DataTable
        caption="Applications"
        rows={rows}
        rowKey={(a) => a.id}
        href={(a) => `${at}/read/${a.id}${keep}`}
        columns={[
          { head: "Name", cell: (a) => nameOf(a) },
          ...(top ? [{ head: "Domain", cell: (a: (typeof rows)[number]) => nameOfDomain(a.domain) }] : []),
          { head: "Your score", cell: (a) => a.mine ?? "Not yet" },
          { head: "Average", cell: (a) => scoreLine(a) },
          { head: "Sent", cell: (a) => showDay(a.sentAt), phone: "hide" },
          { head: "Stage", cell: (a) => <StageStatus stage={a.stage} startsAt={a.startsAt} />, phone: "beside" },
        ]}
        empty={q ? <Empty title="No names match that" action={<ButtonLink look="clear" href={released ? at : `${at}?show=all`}>Show everyone</ButtonLink>}>Try fewer letters.</Empty>
          : <Empty title={empty[show][0]} action={show === "" && counts.every > 0 && <ButtonLink look="clear" href={`${at}?show=all`}>See all of them</ButtonLink>}>{empty[show][1]}</Empty>}
      />
      <Pager total={total} per={PER} />
    </>
  );
}
