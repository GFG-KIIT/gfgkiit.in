import { DashDateTime, DashField, DashLines, DashSelect, FieldRow } from "@/components/dash";
import type { Choice } from "@/components/dash-tasks/people";
import styles from "./meeting.module.css";
import { lengthOptions, modes, type Mode } from "./words";

export function MeetingFields({ domains, everyone, mode = "offline" }: { /** The domains to pick from. With only one there is nothing to pick. */ domains: Choice[]; /** May also be for the whole chapter. */ everyone: boolean; mode?: Mode }) {
  return (
    <>
      <DashField label="What it's about" name="title" maxLength={140} autoComplete="off" />
      <FieldRow>
        <DashDateTime label="When" name="at" />
        <DashSelect label="How long" name="long" options={lengthOptions} />
      </FieldRow>
      {domains.length + Number(everyone) > 1 && <DashSelect label="Who it's for" name="domain" optional={everyone} pick={everyone ? "Everyone" : undefined} options={domains} />}
      {/* The boxes that don't fit the choice are hidden in CSS, so this works before any script does. */}
      <fieldset className={styles.where}>
        <legend>How you meet</legend>
        <div className={styles.modes}>
          {modes.map((m) => (
            <label key={m.value}>
              <input type="radio" name="mode" value={m.value} defaultChecked={m.value === mode} />
              <span><strong>{m.label}</strong><span>{m.hint}</span></span>
            </label>
          ))}
        </div>
        <div className={styles.room}><DashField label="Room" name="place" optional maxLength={120} autoComplete="off" hint="Not booked yet? Add it later." /></div>
        <div className={styles.call}><DashField label="Link to the call" name="link" optional maxLength={500} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} hint="Google Meet, Zoom, Teams, anything that starts with https. No link yet? Add it later." /></div>
      </fieldset>
      <DashLines label="Agenda" name="agenda" optional rows={5} maxLength={4000} hint="One point per line. Everyone it's for can read it before they come." />
    </>
  );
}
