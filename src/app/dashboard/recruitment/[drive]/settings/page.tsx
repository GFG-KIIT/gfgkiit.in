import { ButtonLink, ConfirmButton, Note, Panel, showWhen, Split } from "@/components/dash";
import { findDrive } from "@/components/dash-recruitment/data";
import { DriveForm } from "@/components/dash-recruitment/DriveForm";
import { base, DriveHead } from "@/components/dash-recruitment/parts";
import { asMe, requireAccess } from "@/lib/session";
import { deleteDrive, moveDrive } from "../../actions";

export const metadata = { title: "Drive settings" };

export default async function SettingsPage({ params }: PageProps<"/dashboard/recruitment/[drive]/settings">) {
  const { drive: slug } = await params;
  const me = await requireAccess("vice_president", `/dashboard/recruitment/${slug}/settings`);
  const drive = await findDrive(slug);
  const [{ people }] = await asMe((tx) => tx<{ people: number }[]>`select count(*)::int as people from applications where drive_id = ${drive.id} and stage <> 'withdrawn'`);
  const id = { id: drive.id };
  if (drive.state === "released") return (
    <>
      <DriveHead drive={drive} me={me} />
      <Note>The results are out, so this drive can’t change any more. Plan a new one for the next round.</Note>
      <div><ButtonLink look="clear" href="/dashboard/recruitment/new">Plan a drive</ButtonLink></div>
    </>
  );
  return (
    <>
      <DriveHead drive={drive} me={me} />
      <Split side={
        <>
          {drive.state === "draft" && (
            <Panel title="Open it" line="Only the president and vice president can see it now.">
              <p>{drive.over ? "Its closing time has passed. Save a later one first." : `It shows up on /join. People can apply from ${showWhen(drive.opensAt)}. Save your changes before you open it.`}</p>
              {!drive.over && <div><ConfirmButton action={moveDrive} fields={{ ...id, to: "open" }} bad={false} look="solid" label="Open the drive" title={`Open ${drive.title}?`} what={`Anyone can see it on /join, and KIIT accounts can apply from ${showWhen(drive.opensAt)} until ${showWhen(drive.closesAt)}. It can’t go back to a draft.`} confirm="Open the drive" keep="Not yet" /></div>}
            </Panel>
          )}
          {drive.state === "open" && (
            <Panel title={drive.over ? "Close it" : "It’s open"} actions={<ButtonLink look="clear" small href={`/join/${drive.slug}`}>See its page</ButtonLink>}>
              <p>{drive.over ? "Its time is up, so nobody can apply any more. Close it so you can release results." : `It stops by itself ${showWhen(drive.closesAt)}. To give people longer, change the closing time.`}</p>
              <div><ConfirmButton action={moveDrive} fields={{ ...id, to: "closed" }} bad={!drive.over} label={drive.over ? "Close the drive" : "Close it early"} title={`Close ${drive.title}?`} what="Nobody can apply or change their answers after this. People who applied see that you’re reading. You can open it again if its closing time is still ahead." confirm="Close the drive" keep="Leave it open" /></div>
            </Panel>
          )}
          {drive.state === "closed" && (
            <Panel title="It’s closed">
              <p>{drive.over ? "To open it again, save a later closing time first." : "Its closing time is still ahead, so you can open it again."}</p>
              {!drive.over && <div><ConfirmButton action={moveDrive} fields={{ ...id, to: "open" }} bad={false} label="Open it again" title={`Open ${drive.title} again?`} what="People can apply again, and those who already did can change their answers and their domain. Go over any decisions you’ve made once it closes." confirm="Open it again" keep="Leave it closed" /></div>}
            </Panel>
          )}
          {drive.state === "draft" && (
            <Panel title="Delete it">
              <p>For a draft you no longer need.</p>
              <div><ConfirmButton action={deleteDrive} fields={id} label="Delete the draft" title={`Delete ${drive.title}?`} what="The draft and its interview times disappear for everyone. This can’t be undone." confirm="Delete the draft" keep="Keep it" /></div>
            </Panel>
          )}
        </>
      }>
        {people > 0 && <Note>{people} {people === 1 ? "person has" : "people have"} already applied. Nobody is asked again when you change a question, so older answers may not fit it.</Note>}
        <Panel><DriveForm key={`${base(drive)}:${drive.state}`} drive={drive} /></Panel>
      </Split>
    </>
  );
}
