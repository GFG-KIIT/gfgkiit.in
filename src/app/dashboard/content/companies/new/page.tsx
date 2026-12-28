import { Note, PageHead, Panel } from "@/components/dash";
import { CompanyForm } from "@/components/dash-content/CompanyForm";
import type { Logo } from "@/components/dash-content/LogoWall";
import { asMe, requireRoom } from "@/lib/session";
import { canStore } from "@/lib/storage";

export const metadata = { title: "Add a company" };

export default async function NewCompanyPage() {
  await requireRoom("content", "/dashboard/content/companies/new");
  const others = await asMe((tx) => tx<Logo[]>`select id, name, logo, scale from companies order by sort, name, id`);
  return (
    <>
      <PageHead back={{ href: "/dashboard/content/companies", label: "companies" }} title="Add a company" line="Only where someone from the chapter really works." />
      {canStore() ? <Panel><CompanyForm others={others.map((o) => ({ ...o }))} /></Panel> : <Note>A company needs its logo, and logos can&apos;t be saved yet. Whoever runs the hosting needs to set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.</Note>}
    </>
  );
}
