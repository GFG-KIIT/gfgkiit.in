import { ButtonLink, Empty, Note, PageHead, Panel } from "@/components/dash";
import { CompanyForm } from "@/components/dash-content/CompanyForm";
import type { Logo } from "@/components/dash-content/LogoWall";
import { asMe, requireRoom } from "@/lib/session";
import { canStore } from "@/lib/storage";

export const metadata = { title: "Edit a company" };

export default async function CompanyPage({ params }: PageProps<"/dashboard/content/companies/[id]">) {
  await requireRoom("content", "/dashboard/content/companies");
  const { id } = await params;
  const others = await asMe((tx) => tx<Logo[]>`select id, name, logo, scale from companies order by sort, name, id`);
  const company = others.find((o) => o.id === id);
  if (!company) return <Empty whole title="That company isn't here" action={<ButtonLink look="clear" href="/dashboard/content/companies">Back to companies</ButtonLink>}>It may have been removed, or the link is old.</Empty>;
  return (
    <>
      <PageHead back={{ href: "/dashboard/content/companies", label: "companies" }} title={company.name} />
      {!canStore() && <Note>You can change the name and size. A new logo can&apos;t be saved yet, because storage isn&apos;t set up.</Note>}
      <Panel><CompanyForm company={{ ...company }} others={others.map((o) => ({ ...o }))} /></Panel>
    </>
  );
}
