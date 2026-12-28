import { ActionForm, DashField, FieldRow, Note, Panel } from "@/components/dash";
import { BlockRows, spread } from "@/components/dash-content/BlockRows";
import { ContentHead } from "@/components/dash-content/ContentHead";
import { numberLimits, readNumbers } from "@/components/dash-content/blocks";
import { getProduct } from "@/lib/content-db";
import { asMe, requireRoom } from "@/lib/session";
import { saveNumbers } from "../actions";

export const metadata = { title: "KIITKatalog numbers" };

export default async function NumbersPage() {
  await requireRoom("content", "/dashboard/content/numbers");
  const [block] = await asMe((tx) => tx<{ value: unknown; seen: string }[]>`select value, updated_at::text as seen from site_blocks where key = 'product_numbers'`);
  const numbers = readNumbers(block?.value), { href } = await getProduct();
  return (
    <>
      <ContentHead line="The four numbers under KIITKatalog on the home page." />
      {!numbers && <Note>{block ? "What was saved here can't be read any more. Write the four numbers again." : "Nothing is saved here yet, so the site shows the numbers it was built with."}</Note>}
      <Panel title="Copy them, don't guess them" line={<>They come from the counters on <a href={href} target="_blank" rel="noopener" className="underline underline-offset-4">KIITKatalog&apos;s own sign-in page</a>. Open it, and type what it says today.</>}>
        <ActionForm action={saveNumbers} submit="Save the numbers" fields={{ seen: block?.seen ?? "" }} defaults={spread(numbers)}>
          <BlockRows names={["First number", "Second number", "Third number", "Fourth number"]}>
            {(i) => (
              <FieldRow>
                <DashField label="Value" name={`value-${i}`} maxLength={numberLimits.value} inputMode="text" autoComplete="off" hint={i ? undefined : "As the page shows it, like 1,289 or 4,200+."} />
                <DashField label="What it counts" name={`label-${i}`} maxLength={numberLimits.label} autoComplete="off" hint={i ? undefined : "Lower case, like “past papers”."} />
              </FieldRow>
            )}
          </BlockRows>
        </ActionForm>
      </Panel>
    </>
  );
}
