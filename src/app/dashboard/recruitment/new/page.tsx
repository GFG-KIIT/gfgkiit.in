import { PageHead, Panel } from "@/components/dash";
import { DriveForm } from "@/components/dash-recruitment/DriveForm";
import { requireAccess } from "@/lib/session";

export const metadata = { title: "Plan a drive" };

export default async function NewDrivePage() {
  await requireAccess("vice_president", "/dashboard/recruitment/new");
  return (
    <>
      <PageHead back={{ href: "/dashboard/recruitment", label: "recruitment" }} title="Plan a drive" line="It’s saved as a draft. Only the president and vice president see it until you open it." />
      <Panel><DriveForm /></Panel>
    </>
  );
}
