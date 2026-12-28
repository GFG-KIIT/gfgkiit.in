import { io } from "next/cache";
import { ButtonLink, Empty, PageHead, Panel } from "@/components/dash";
import { AlumnusForm, type Alumnus } from "@/components/dash-content/AlumnusForm";
import { asMe, requireRoom } from "@/lib/session";
import { canStore } from "@/lib/storage";

export const metadata = { title: "Edit alumni" };

export default async function AlumnusPage({ params }: PageProps<"/dashboard/content/alumni/[id]">) {
  await requireRoom("content");
  const { id } = await params;
  await io(); // the year has to be today's, not the build's
  const [person] = await asMe((tx) => tx<Alumnus[]>`select id, name, avatar, batch, then_role, now_role, achievement, consent, published from alumni where id::text = ${id}`);
  if (!person) return <Empty whole title="That entry isn't here" action={<ButtonLink look="clear" href="/dashboard/content">Back to alumni</ButtonLink>}>It may have been deleted, or the link is old.</Empty>;
  return (
    <>
      <PageHead back={{ href: "/dashboard/content", label: "alumni" }} title={person.name} line={person.published ? "On the site now. Changes show up as soon as you save." : "Not on the site."} />
      <Panel><AlumnusForm person={{ ...person }} canStore={canStore()} thisYear={new Date().getFullYear()} /></Panel>
    </>
  );
}
