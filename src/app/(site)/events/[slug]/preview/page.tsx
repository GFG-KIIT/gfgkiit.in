import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asEvent, loadEvent } from "@/app/dashboard/events/data";
import { asMe, getMe } from "@/lib/session";
import { EventView } from "../View";
import s from "./preview.module.css";

/** Read fresh for whoever is asking, and never kept: the public may not see this yet. */
export const instant = false;
export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

/** An event on its real page, live or not, with a place kept for whatever is still missing. Only for the people who run it: to anyone else it doesn't exist. */
export default async function PreviewPage({ params }: PageProps<"/events/[slug]/preview">) {
  const { slug } = await params;
  if (!(await getMe())) redirect(`/sign-in?next=${encodeURIComponent(`/events/${slug}/preview`)}`);
  const [row] = await asMe((tx) => tx<{ id: string }[]>`select id from events where slug = ${slug}`);
  const event = row && (await loadEvent(row.id));
  if (!event) notFound();
  if (event.state === "cancelled" || event.over) redirect(`/events/${slug}`);
  return (
    <>
      <p className={s.bar}>Only the team sees this. <Link href={`/dashboard/events/${event.id}`}>Go back</Link></p>
      <EventView event={asEvent(event)} closed={event.closed} preview />
    </>
  );
}
