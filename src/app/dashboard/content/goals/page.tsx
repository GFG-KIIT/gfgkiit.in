import { ActionForm, DashField, DashText, Note, Panel } from "@/components/dash";
import { BlockRows, spread } from "@/components/dash-content/BlockRows";
import { ContentHead } from "@/components/dash-content/ContentHead";
import { goalLimits, readGoals } from "@/components/dash-content/blocks";
import { asMe, requireRoom } from "@/lib/session";
import { saveGoals } from "../actions";

export const metadata = { title: "Goals" };

export default async function GoalsPage() {
  await requireRoom("content", "/dashboard/content/goals");
  const [block] = await asMe((tx) => tx<{ value: unknown; seen: string }[]>`select value, updated_at::text as seen from site_blocks where key = 'goals'`);
  const goals = readGoals(block?.value);
  return (
    <>
      <ContentHead line="The three promises under “Hold us to these”, each beside something that already shows it." />
      {!goals && <Note>{block ? "What was saved here can't be read any more. Write the three goals again." : "Nothing is saved here yet, so the site shows the goals it was built with."}</Note>}
      <Panel>
        <ActionForm action={saveGoals} submit="Save the goals" fields={{ seen: block?.seen ?? "" }} defaults={spread(goals)}>
          <BlockRows names={["First promise", "Second promise", "Third promise"]}>
            {(i) => (
              <>
                <DashField label="Title" name={`title-${i}`} maxLength={goalLimits.title} />
                <DashText label="Line" name={`line-${i}`} rows={3} maxLength={goalLimits.line} hint="One or two short sentences." />
                <DashField label="Proof so far" name={`proof-${i}`} maxLength={goalLimits.proof} hint="It has to be real, and something anyone could check today. If you can't show it, pick another." />
              </>
            )}
          </BlockRows>
        </ActionForm>
      </Panel>
    </>
  );
}
