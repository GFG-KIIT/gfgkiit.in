import "server-only";
import { asMe } from "@/lib/session";

/** Events to put a bill on, the closest in time first. Drafts and cancelled ones cost money too. */
export async function billEvents(wanted = "") {
  const events = await asMe((tx) => tx<{ id: string; slug: string; title: string; near: boolean }[]>`
    select id, slug, title, greatest(starts_at - now(), now() - ends_at) < interval '14 days' as near
    from events order by greatest(starts_at - now(), now() - ends_at, interval '0'), starts_at limit 300`);
  const options = [...events.map((e) => ({ value: e.id, label: e.title })), { value: "chapter", label: "The whole chapter, no event" }];
  // Guess only when an event is close. A wrong guess is worse than one more tap.
  const start = wanted === "chapter" ? "chapter" : (events.find((e) => e.slug === wanted) ?? (events[0]?.near ? events[0] : undefined))?.id ?? "";
  return { options, start };
}
export const noFiles = "File storage isn't set up yet, so bills are saved without their photo. Keep the paper one.";
