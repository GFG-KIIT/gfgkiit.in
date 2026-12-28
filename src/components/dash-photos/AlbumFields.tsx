import { DashCheck, DashField, DashLines, FieldRow } from "@/components/dash";

/** The words of an album that belongs to no event. */
export const AlbumFields = () => (
  <>
    <DashField label="Title" name="title" maxLength={100} hint="What people would call it: Farewell 2027." />
    <FieldRow>
      <DashField label="When" name="date" maxLength={60} optional hint="In words: March 2027, or Most Fridays." />
      <DashField label="Where" name="place" maxLength={120} optional />
    </FieldRow>
    <DashLines label="A few words about it" name="text" optional hint="Each line becomes its own paragraph above the photos." />
    <DashCheck label="Show it on the site" name="published" hint="Untick it while you're still choosing photos." />
  </>
);
