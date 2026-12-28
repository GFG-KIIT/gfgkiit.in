import { ButtonLink, DashCheck, Empty, Note, oneParam, PageHead, Panel, Stack, Toolbar } from "@/components/dash";
import { domainFrom, everyone, findDrive, listSlots } from "@/components/dash-recruitment/data";
import { InviteForm } from "@/components/dash-recruitment/InviteForm";
import { base, DomainFilter, nameOf, notTheirs, scoreLine } from "@/components/dash-recruitment/parts";
import { nameOfDomain } from "@/components/join/words";
import { wired } from "@/lib/env";
import { requireRoom } from "@/lib/session";

export const metadata = { title: "Invite to interview" };

export default async function InvitePage({ params, searchParams }: PageProps<"/dashboard/recruitment/[drive]/invite">) {
  const { drive: slug } = await params;
  const me = await requireRoom("recruitment", `/dashboard/recruitment/${slug}/invite`);
  const drive = await findDrive(slug);
  const domain = domainFrom(drive, oneParam((await searchParams).domain));
  const at = base(drive);
  const [all, slots] = notTheirs(drive, me) || drive.state === "draft" || drive.state === "released" ? [[], []] : await Promise.all([everyone(drive.id, domain), listSlots(drive.id, domain)]);
  const waiting = all.filter((a) => a.stage === "applied");
  const groups = drive.domains.map((d) => {
    const free = slots.filter((s) => s.domain === d && s.state === "next").reduce((n, s) => n + Math.max(0, s.roomFor - s.people.length), 0);
    return { domain: d, people: waiting.filter((a) => a.domain === d), free: free - all.filter((a) => a.domain === d && a.stage === "interview" && !a.startsAt).length };
  }).filter((g) => g.people.length);
  return (
    <>
      <PageHead back={{ href: at, label: "the list" }} title="Invite to interview" line={`${wired.mailsPeople() ? "They each get a mail and pick" : "They each pick"} their own time. Once invited, their answers are fixed.`} />
      {!wired.mailsPeople() && <Note>The site doesn’t mail students. They see the invitation on their own page, so write to them yourself.</Note>}
      <Toolbar><DomainFilter drive={drive} me={me} /></Toolbar>
      {groups.length ? (
        <Panel>
          <InviteForm key={domain}>
            {groups.map((g) => (
              <Stack key={g.domain}>
                <div>
                  <h2>{nameOfDomain(g.domain)}</h2>
                  <p>{g.free > 0 ? `${g.free} free ${g.free === 1 ? "place" : "places"} left to pick from.` : "There aren’t enough interview times. "}{g.free <= 0 && <ButtonLink look="quiet" small href={`${at}/interviews/add?domain=${g.domain}`}>Add times first</ButtonLink>}</p>
                </div>
                <div>{g.people.map((a) => <DashCheck key={a.id} label={nameOf(a)} name={`who-${a.id}`} hint={a.mine === null ? "You haven’t scored this one." : `You gave ${a.mine}. ${scoreLine(a)}.`} />)}</div>
              </Stack>
            ))}
          </InviteForm>
        </Panel>
      ) : <Empty title="Nobody left to invite" action={<ButtonLink look="clear" href={`${at}?show=interview`}>See who’s invited</ButtonLink>}>Everyone who applied has been invited, or nobody has applied yet.</Empty>}
    </>
  );
}
