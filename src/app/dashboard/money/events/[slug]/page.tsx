import { notFound } from "next/navigation";
import { pageParam } from "@/components/dash";
import { Ledger } from "@/components/dash-money/Ledger";
import { readBills, readOwed } from "@/components/dash-money/read";
import { asMe, requireRoom } from "@/lib/session";

export const metadata = { title: "Money for an event" };
const PER = 25;

export default async function EventMoneyPage({ params, searchParams }: PageProps<"/dashboard/money/events/[slug]">) {
  const { slug } = await params;
  await requireRoom("money", `/dashboard/money/events/${slug}`);
  const page = pageParam((await searchParams).page);
  const found = await asMe(async (tx) => {
    const [event] = await tx<{ id: string; title: string; slug: string; planned: string | null; notes: string | null; spent: string }[]>`
      select e.id, e.title, e.slug, b.planned_paise as planned, b.notes, (select coalesce(sum(amount_paise), 0)::text from bills where event_id = e.id) as spent
      from events e left join budgets b on b.event_id = e.id where e.slug = ${slug}`;
    return event && { event, bills: await readBills(tx, { event: event.id, limit: PER, offset: (page - 1) * PER }), owed: await readOwed(tx, event.id) };
  });
  if (!found) notFound();
  const { event, bills, owed } = found;
  return <Ledger title={event.title} slug={event.slug} event={event} spent={event.spent} bills={bills} owed={owed} per={PER} />;
}
