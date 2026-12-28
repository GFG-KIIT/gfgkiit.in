import { ActionForm, DashCheck, DashDateTime, DashField, DashText, FieldError, FieldRow } from "@/components/dash";
import { saveDrive } from "@/app/dashboard/recruitment/actions";
import type { Question } from "@/components/join/words";
import { domains } from "@/lib/content";
import type { Drive } from "./data";
import { QuestionBuilder } from "./QuestionBuilder";
import s from "./recruitment.module.css";

/** Plain starting points. Change them freely. */
const usual: Question[] = [
  { id: "why", label: "Why this domain?", hint: "What made you pick it. A few lines are enough.", max: 600, required: true },
  { id: "made", label: "What have you made, organised or learned so far?", hint: "Any size counts. Add a link if there is one. If you’re starting from zero, say so.", max: 800, required: true },
  { id: "time", label: "How much time can you give in a normal week?", hint: "", max: 200, required: true },
  { id: "else", label: "Is there anything else we should know?", hint: "", max: 400, required: false },
];

export function DriveForm({ drive }: { drive?: Drive }) {
  const defaults = drive
    ? { title: drive.title, slug: drive.slug, intro: drive.intro, opensAt: drive.opensAt.toISOString(), closesAt: drive.closesAt.toISOString(), ...Object.fromEntries(drive.domains.map((d) => [`domain-${d}`, true])) }
    : {};
  return (
    <ActionForm action={saveDrive} submit={drive ? "Save the changes" : "Save as a draft"} fields={drive ? { id: drive.id, was: drive.slug } : undefined} defaults={defaults}>
      <FieldRow>
        <DashField label="Name" name="title" maxLength={100} hint="People see this as the title of the page." />
        <DashField label="Address" name="slug" maxLength={61} optional={!drive} autoCapitalize="none" spellCheck={false} hint={drive ? "The part after /join/. Changing it breaks links people already have." : "The part after /join/. Leave it empty and it’s made from the name."} />
      </FieldRow>
      <DashText label="What this drive is" name="intro" rows={4} maxLength={1000} optional hint="Who it’s for and what happens after applying. Shown above the form." />
      <FieldRow>
        <DashDateTime label="Opens" name="opensAt" />
        <DashDateTime label="Closes" name="closesAt" hint="People can change their answers until then." />
      </FieldRow>
      <fieldset className={s.domains}>
        <legend>Domains taking people</legend>
        <FieldError name={`domain-${domains[0].slug}`} />
        <div>{domains.map((d) => <DashCheck key={d.slug} label={d.name} name={`domain-${d.slug}`} errorAbove />)}</div>
      </fieldset>
      <QuestionBuilder start={drive ? drive.questions : usual} />
    </ActionForm>
  );
}
