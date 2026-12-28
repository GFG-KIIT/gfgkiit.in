import "server-only";
import type { ChapterEvent } from "@/content/types";
import { formatWhen } from "@/lib/content";
import { asMe } from "@/lib/session";

type Dates = { startsAt: Date; endsAt: Date; precision: ChapterEvent["precision"] | null };
/** As much of the date as the chapter really knows. */
export const eventWhen = (e: Dates) => formatWhen({ startsAt: e.startsAt.toISOString(), endsAt: e.endsAt.toISOString(), precision: e.precision ?? undefined });

export type RunEvent = Dates & { id: string; title: string; slug: string; over: boolean };
/** One event, if the person asking runs it. Otherwise null, which pages turn into "not here". */
export async function myEvent(slug: string): Promise<RunEvent | null> {
  const [event] = await asMe((tx) => tx<RunEvent[]>`
    select id, title, slug, starts_at as "startsAt", ends_at as "endsAt", precision, ends_at <= now() as over
    from events where slug = ${slug} and state = 'published' and app.runs_event(id)`);
  return event ?? null;
}
