import { ActionForm, ButtonLink, DashField, DashSelect, FieldRow, LinkTabs, PageHead, Panel } from "@/components/dash";
import { domainOptions, yearOptions } from "@/components/dash-people/words";
import { requireAccess } from "@/lib/session";
import { addPerson } from "./actions";

export const metadata = { title: "Add someone" };

export default async function AddPersonPage() {
  await requireAccess("vice_president", "/dashboard/people/add");
  return (
    <>
      <PageHead back={{ href: "/dashboard/people", label: "people" }} title="Add people" line="For someone who hasn't signed in yet. They show on the members wall straight away, and the site matches them by email when they first sign in." />
      <LinkTabs label="How to add them" items={[{ href: "/dashboard/people/add", label: "One person" }, { href: "/dashboard/people/add-many", label: "Paste a list" }]} />
      <Panel>
        <ActionForm action={addPerson} submit="Add them" sending="Adding" defaults={{ title: "Member" }} resetOnOk also={<ButtonLink look="quiet" href="/dashboard/people">Back to the list</ButtonLink>}>
          <DashField label="Name" name="name" maxLength={80} autoComplete="off" />
          <DashField label="KIIT email" name="email" type="email" maxLength={160} autoComplete="off" autoCapitalize="none" spellCheck={false} hint="Exactly as Google has it. If it's wrong, the site won't recognise them." />
          <FieldRow>
            <DashSelect label="Domain" name="domain" options={domainOptions} />
            <DashSelect label="Year" name="year" options={yearOptions} pick="Not sure" optional />
          </FieldRow>
          <DashField label="Title" name="title" maxLength={60} optional hint="It gives no access, but decides where they show on the site: ending in “lead” is a domain lead, anything else is the core team. Empty means Member." />
        </ActionForm>
      </Panel>
    </>
  );
}
