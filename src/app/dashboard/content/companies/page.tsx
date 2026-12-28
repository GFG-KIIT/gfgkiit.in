import { ButtonLink, ConfirmButton, DataTable, Empty } from "@/components/dash";
import { ContentHead } from "@/components/dash-content/ContentHead";
import { LogoWall, type Logo } from "@/components/dash-content/LogoWall";
import { MoveButtons } from "@/components/dash-content/MoveButtons";
import { asMe, requireRoom } from "@/lib/session";
import { deleteCompany } from "../actions";

export const metadata = { title: "Companies" };

export default async function CompaniesPage() {
  await requireRoom("content", "/dashboard/content/companies");
  const rows = await asMe((tx) => tx<Logo[]>`select id, name, logo, scale from companies order by sort, name, id`);
  const add = <ButtonLink href="/dashboard/content/companies/new">Add a company</ButtonLink>;
  return (
    <>
      <ContentHead line="Where people from the chapter work. The logos run along the home page in this order." actions={rows.length > 0 && add} />
      {rows.length > 0 && <LogoWall logos={rows.map((r) => ({ ...r }))} />}
      <DataTable
        caption="Companies"
        rows={rows}
        rowKey={(c) => c.id}
        href={(c) => `/dashboard/content/companies/${c.id}`}
        columns={[
          { head: "Company", cell: (c) => c.name },
          { head: "Size", cell: (c) => `${Math.round(c.scale * 100)}%`, align: "end", phone: "beside" },
        ]}
        actions={(c) => (
          <>
            <MoveButtons list="companies" id={c.id} name={c.name} first={c === rows[0]} last={c === rows[rows.length - 1]} />
            <ConfirmButton action={deleteCompany} fields={{ id: c.id }} small about={c.name} label="Remove" title={`Remove ${c.name}?`} what="Its logo leaves the home page. To bring it back, you'd have to add the logo again." confirm="Remove the company" keep="Keep it" />
          </>
        )}
        empty={<Empty title="No companies yet" action={add}>Add one only if someone from the chapter really works there.</Empty>}
      />
    </>
  );
}
