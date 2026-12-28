import { ActionForm, ButtonLink, DashDateTime, DashField, DashSelect, Empty, FieldRow, oneParam, PageHead, Panel } from "@/components/dash";
import { domainFrom, findDrive } from "@/components/dash-recruitment/data";
import { base, notTheirs } from "@/components/dash-recruitment/parts";
import { nameOfDomain } from "@/components/join/words";
import { isTop } from "@/lib/access";
import { requireRoom } from "@/lib/session";
import { addSlots } from "../../../actions";

export const metadata = { title: "Add interview times" };

export default async function AddTimesPage({ params, searchParams }: PageProps<"/dashboard/recruitment/[drive]/interviews/add">) {
  const { drive: slug } = await params;
  const me = await requireRoom("recruitment", `/dashboard/recruitment/${slug}/interviews/add`);
  const drive = await findDrive(slug);
  const back = `${base(drive)}/interviews`;
  const mine = isTop(me.access) ? drive.domains : drive.domains.filter((d) => d === me.domain);
  const domain = domainFrom(drive, oneParam((await searchParams).domain)) || (mine.length === 1 ? mine[0] : "");
  return (
    <>
      <PageHead back={{ href: back, label: "interviews" }} title="Add interview times" line="One run at a time: a room, a start, and how many in a row." />
      {notTheirs(drive, me) || drive.state === "released" ? <Empty title="You can’t add times here">{drive.state === "released" ? "The results are out, so the interviews are over." : "Your domain isn’t in this drive."}</Empty> : (
        <Panel>
          <ActionForm action={addSlots} submit="Add the times" sending="Adding" fields={{ drive: drive.id }} defaults={{ domain, every: 15, many: 8, room: 1 }} also={<ButtonLink look="quiet" href={back}>See the day</ButtonLink>}>
            <FieldRow>
              <DashSelect label="Domain" name="domain" options={mine.map((d) => ({ value: d, label: nameOfDomain(d) }))} />
              <DashField label="Place" name="place" maxLength={120} hint="A room, or a meeting link." />
            </FieldRow>
            <FieldRow>
              <DashDateTime label="First one starts" name="from" />
              <DashField label="One every (minutes)" name="every" type="number" inputMode="numeric" min={5} max={180} />
            </FieldRow>
            <FieldRow>
              <DashField label="How many times" name="many" type="number" inputMode="numeric" min={1} max={60} />
              <DashField label="People at each time" name="room" type="number" inputMode="numeric" min={1} max={50} hint="More than 1 for a group interview." />
            </FieldRow>
          </ActionForm>
        </Panel>
      )}
    </>
  );
}
