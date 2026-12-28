import { ButtonLink, DataTable, Note, PageHead, Panel } from "@/components/dash";
import { listNames, lists } from "@/components/dash-downloads/lists";
import { requireRoom } from "@/lib/session";

export const metadata = { title: "Downloads" };

/** Plain links with `download`: these are files, not pages to move to. */
export default async function DownloadsPage() {
  await requireRoom("downloads");
  return (
    <>
      <PageHead title="Downloads" line="Everything the site knows, as sheets. Use them to write to people, or to keep a copy." />
      <Panel
        title="Everything in one file"
        line="An Excel file with a tab for each list below. It opens in Google Sheets too."
        actions={<ButtonLink href="/dashboard/downloads/everything.xlsx" prefetch={false} download>Download everything</ButtonLink>}
      >
        <Note>These files hold people&apos;s names and emails. Put addresses in Bcc, share a file only with whoever needs it, and delete it when you&apos;re done. The site can&apos;t clear a copy on your computer.</Note>
      </Panel>
      <DataTable
        caption="Lists"
        rows={listNames}
        rowKey={(name) => name}
        columns={[
          { head: "List", cell: (name) => lists[name].label, width: "18%" },
          { head: "What's in it", cell: (name) => lists[name].what, loose: true },
        ]}
        actions={(name) => <ButtonLink look="clear" small href={`/dashboard/downloads/${name}.csv`} prefetch={false} download>Download<span className="sr-only">: {lists[name].label}</span></ButtonLink>}
        empty={null}
      />
    </>
  );
}
