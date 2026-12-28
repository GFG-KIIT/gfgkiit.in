"use server";
import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { text } from "@/components/dash/helpers";
import { isId } from "@/components/dash-people/words";
import { mayEnter } from "@/lib/access";
import { failed, ok, type ActionState } from "@/lib/action";
import { reason } from "@/lib/db";
import { asMe, getMe } from "@/lib/session";
import { tags } from "@/lib/tags";

const why: Record<string, string> = {
  not_allowed: "Only a president can hand over.",
  president_is_leaving: "The new president is on the list of people leaving. Go back and take them off it.",
  president_not_ready: "The new president has to be approved and have signed in once. Pick someone else, or ask them to sign in first.",
  last_president: "That would leave the chapter without a president. Go back and check who you picked.",
  duplicate: "There's already a year with that name. Go back and pick another.",
  invalid: "A year's name needs 4 to 20 characters. Go back and fix it.",
};

/** Closes this year for everyone at once. The person pressing it is usually a plain member, or gone, by the time it returns. */
export async function handOver(_: ActionState, data: FormData): Promise<ActionState> {
  const me = await getMe();
  if (!me || !mayEnter(me, "handover")) return failed(why.not_allowed);
  const year = text(data, "year"), old = text(data, "old"), president = text(data, "president");
  const leaving = text(data, "leaving").split(",").filter(Boolean);
  if (!isId(president) || !leaving.every(isId)) return failed("Something in the form got lost. Reload the page and start again.");
  if (year.length < 4 || year.length > 20) return failed(why.invalid);
  if (text(data, "confirm") !== year) return failed("Not handed over yet.", {}, { confirm: `Type ${year} exactly as it's written here.` });
  try {
    const [{ left }] = await asMe(async (tx) => {
      // The first handover has no open year to close, so it gets its name here.
      if (old) await tx`insert into terms (name) select ${old} where not exists (select from terms where ended_at is null)`;
      return tx<{ left: number }[]>`select (app.hand_over(${year}, ${president}, ${`{${leaving.join()}}`}::uuid[]) ->> 'left')::int as left`;
    });
    // Not updateTag: that would redraw this page, which its own reader may no longer open, and the next steps would vanish.
    after(() => revalidateTag(tags.people, { expire: 0 }));
    return ok(`${year} is open.`, { left, now: president === me.personId ? "president" : leaving.includes(me.personId) ? "alumni" : "member" });
  } catch (error) {
    return failed(why[reason(error)] ?? "Nothing was handed over, and nothing changed. Try again.");
  }
}
