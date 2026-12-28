import { LinkTabs, PageHead } from "@/components/dash";
import { RosterForm } from "@/components/dash-people/RosterForm";
import { domainOptions } from "@/components/dash-people/words";
import { requireAccess } from "@/lib/session";

export const metadata = { title: "Paste a list" };

export default async function AddManyPage() {
  await requireAccess("vice_president", "/dashboard/people/add-many");
  return (
    <>
      <PageHead back={{ href: "/dashboard/people", label: "people" }} title="Add people" line="Copy the rows from your spreadsheet and paste them here. You see what the site understood before anything is saved." />
      <LinkTabs label="How to add them" items={[{ href: "/dashboard/people/add", label: "One person" }, { href: "/dashboard/people/add-many", label: "Paste a list" }]} />
      <RosterForm domains={domainOptions} />
    </>
  );
}
