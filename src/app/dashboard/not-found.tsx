import { ButtonLink, Empty } from "@/components/dash/parts";
import { isTop } from "@/lib/access";
import { getMe } from "@/lib/session";

/** Also what someone sees when a room isn't open to them, so the wording covers both. */
export default async function DashboardNotFound() {
  const me = await getMe().catch(() => null);
  return (
    <Empty whole title="That page isn't here, or isn't open to you" action={<ButtonLink look="clear" href="/dashboard">Go to the overview</ButtonLink>}>
      It may have been removed.{!(me && isTop(me.access)) && " If you need it for your work, ask the president to change your access."}
    </Empty>
  );
}
