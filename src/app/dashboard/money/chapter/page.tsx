import { pageParam } from "@/components/dash";
import { Ledger } from "@/components/dash-money/Ledger";
import { readBills, readOwed } from "@/components/dash-money/read";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Money not for one event" };
const PER = 25;

/** Hosting, a banner that gets used all year: bills that belong to no event. For the president and vice president only, like in the database. */
export default async function ChapterMoneyPage({ searchParams }: PageProps<"/dashboard/money/chapter">) {
  await requireRoom("money", "/dashboard/money/chapter");
  const page = pageParam((await searchParams).page);
  const { spent, bills, owed } = await asMe(async (tx) => {
    const [{ spent }] = await tx<{ spent: string }[]>`select coalesce(sum(amount_paise), 0)::text as spent from bills where event_id is null`;
    return { spent, bills: await readBills(tx, { event: "chapter", limit: PER, offset: (page - 1) * PER }), owed: await readOwed(tx, "chapter") };
  });
  return <Ledger title="Not for one event" slug="chapter" spent={spent} bills={bills} owed={owed} per={PER} />;
}
