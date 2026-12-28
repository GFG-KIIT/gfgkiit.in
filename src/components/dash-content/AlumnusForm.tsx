"use client";
import { useEffect, useState, type ChangeEvent } from "react";
import { saveAlumnus } from "@/app/dashboard/content/actions";
import { ActionForm, Avatar, ButtonLink, DashCheck, DashField, DashText, FieldRow, Note, SubmitButton } from "@/components/dash";
import { PICTURES, isHeic, smaller } from "@/components/dash-photos/files";
import { failed, type Action } from "@/lib/action";
import styles from "./content.module.css";

export type Alumnus = { id: string; name: string; avatar: string | null; batch: number; then_role: string; now_role: string; achievement: string; consent: boolean; published: boolean };

/** The photo is made small in the browser first: a phone's photo is bigger than the server takes. */
const save: Action = async (last, data) => {
  const photo = data.get("photo");
  if (photo instanceof File && photo.size) {
    try {
      data.set("photo", await smaller(photo, 1000));
    } catch {
      return failed("Not saved yet. Check the photo.", {}, { photo: isHeic(photo) ? "This browser can't open iPhone HEIC photos. Save it as a JPEG and pick it again." : "This browser can't open that file. Try a JPEG or PNG." });
    }
  }
  return saveAlumnus(last, data);
};

export function AlumnusForm({ person, canStore, thisYear }: { person?: Alumnus; canStore: boolean; thisYear: number }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [name, setName] = useState(person?.name ?? "");
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked); }, [picked]);
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setPicked(file ? URL.createObjectURL(file) : null);
  };
  return (
    <ActionForm
      action={save}
      fields={person && { id: person.id }}
      defaults={person && { ...person, id: null }}
      buttons={
        person?.published ? (
          <>
            <SubmitButton name="then" value="keep">Save</SubmitButton>
            <SubmitButton look="clear" name="then" value="hide">Save and take off the site</SubmitButton>
          </>
        ) : (
          <>
            <SubmitButton name="then" value="publish">Save and put on the site</SubmitButton>
            <SubmitButton look="clear" name="then" value="hide">Save for later</SubmitButton>
          </>
        )
      }
      also={<ButtonLink look="quiet" href="/dashboard/content">Cancel</ButtonLink>}
    >
      <FieldRow>
        <DashField label="Name" name="name" maxLength={80} autoComplete="off" onChange={(e) => setName(e.target.value)} />
        <DashField label="Graduated in" name="batch" type="number" inputMode="numeric" min={2020} max={thisYear} hint="The year, like 2025." />
      </FieldRow>
      {canStore ? (
        <div className={styles.photo}>
          <Avatar name={name || "?"} src={picked ?? person?.avatar} size={84} />
          <DashField label="Photo" name="photo" type="file" accept={PICTURES} optional onChange={pick} hint={person?.avatar ? "Pick one only to replace it. It's cut to a square." : "It's cut to a square. Without one, the medal shows their initials."} />
        </div>
      ) : <Note>Photos can&apos;t be saved yet, because storage isn&apos;t set up. The medal shows their initials until then.</Note>}
      {person?.avatar && <DashCheck label="Remove the photo and show initials" name="drop" />}
      <DashField label="What they did here" name="then_role" maxLength={80} hint="Like “Web lead” or “Ran the first CodeRush”." />
      <DashField label="What they do now" name="now_role" maxLength={120} hint="In their words. Name the company only if they're happy with that." />
      <DashText label="What's worth celebrating" name="achievement" rows={2} maxLength={200} hint="One true thing, about ten words. It's the biggest text beside the medal." />
      <DashCheck label="They said yes to being on the site" name="consent" hint="To their name, photo and these words. Without it, this stays off the site." />
    </ActionForm>
  );
}
