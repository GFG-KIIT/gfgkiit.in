"use client";

import { DashField, DashSelect, FieldRow } from "@/components/dash/forms";
import { yearOptions } from "@/lib/account";

/** The same questions on /welcome and /me. Goes inside an ActionForm. Only members have a place on the wall, so only they get `wall`. */
export function ProfileFields({ nameFixed, wall }: {
  /** Why the name can't change, and who can change it. */
  nameFixed?: string;
  wall?: { domains: { slug: string; name: string }[]; /** For everyone below the core team. */ fixed?: { name: string; why: string } };
}) {
  const year = <DashSelect label="Year" name="year" options={yearOptions} hint={wall ? undefined : "We ask once, so RSVPs don’t have to."} />;
  return (
    <>
      <DashField label="Name" name="name" autoComplete="name" maxLength={80} readOnly={Boolean(nameFixed)} hint={nameFixed ?? "The one people know you by. It goes on your pass and your certificates."} />
      {!wall ? year : (
        <>
          <FieldRow>
            {wall.fixed
              ? <DashField label="Domain" name="domain-shown" defaultValue={wall.fixed.name} readOnly hint={wall.fixed.why} />
              : <DashSelect label="Domain" name="domain" options={wall.domains.map((d) => ({ value: d.slug, label: d.name }))} pick="No domain" optional />}
            {year}
          </FieldRow>
          <DashField label="LinkedIn" name="linkedin" optional maxLength={300} autoCapitalize="none" spellCheck={false} hint="A username or the whole address. Links show on the members wall, so leave out what you’d rather keep." />
          <FieldRow>
            <DashField label="GitHub" name="github" optional maxLength={300} autoCapitalize="none" spellCheck={false} />
            <DashField label="Instagram" name="instagram" optional maxLength={300} autoCapitalize="none" spellCheck={false} />
          </FieldRow>
        </>
      )}
    </>
  );
}
