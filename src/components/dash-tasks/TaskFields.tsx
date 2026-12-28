import { DashField, DashSelect, DashText, FieldRow } from "@/components/dash";
import type { Choice } from "./people";

/** Everything about a task but its title. Used when adding one and when changing one. */
export function TaskFields({ people, events, domains, everyone }: { people: Choice[]; events: Choice[]; /** The domains to pick from. With only one there is nothing to pick. */ domains: Choice[]; /** May also be for the whole chapter. */ everyone: boolean }) {
  return (
    <>
      <FieldRow>
        <DashSelect label="Who has it" name="owner" optional pick="Nobody yet" options={people} />
        <DashField label="Due" name="due" type="date" optional />
      </FieldRow>
      <FieldRow>
        {domains.length + Number(everyone) > 1 && <DashSelect label="For" name="domain" optional={everyone} pick={everyone ? "Everyone" : undefined} options={domains} />}
        <DashSelect label="Event" name="event" optional pick="No event" options={events} />
      </FieldRow>
      <DashText label="Details" name="details" optional rows={3} maxLength={4000} />
    </>
  );
}
