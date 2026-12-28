import { notFound } from "next/navigation";
import { ActionForm, ButtonLink, PageHead, Panel, oneParam } from "@/components/dash";
import { MeetingFields } from "@/components/dash-meetings/MeetingFields";
import { domainsFor, forWhom } from "@/components/dash-tasks/shared";
import { forChapter } from "@/lib/access";
import { requireRoom } from "@/lib/session";
import { addMeeting } from "../actions";

export const metadata = { title: "Set up a meeting" };

export default async function NewMeetingPage({ searchParams }: PageProps<"/dashboard/meetings/new">) {
  const me = await requireRoom("meetings", "/dashboard/meetings/new");
  const everyone = forChapter(me), domains = domainsFor(me), asked = oneParam((await searchParams).domain);
  if (!everyone && !domains.length) notFound();
  const domain = domains.find((d) => d.value === asked)?.value ?? (everyone ? null : domains.find((d) => d.value === me.domain)?.value) ?? null;
  return (
    <>
      <PageHead back={{ href: "/dashboard/meetings", label: "meetings" }} title="Set up a meeting" line={`${everyone ? "Everyone it's for" : domains.length > 1 ? "The people it's for" : `Everyone in ${forWhom(domains[0].value)}`} will see it on their Meetings page. No mail goes out, so tell them too.`} />
      <Panel>
        <ActionForm action={addMeeting} submit="Set up the meeting" defaults={{ domain, long: 60 }} also={<ButtonLink look="quiet" href="/dashboard/meetings">Cancel</ButtonLink>}>
          <MeetingFields domains={domains} everyone={everyone} />
        </ActionForm>
      </Panel>
    </>
  );
}
