import { cookies } from "next/headers";
import { NEXT_COOKIE } from "@/lib/account";
import { asSystem, reason } from "@/lib/db";
import { wired } from "@/lib/env";
import { supabase } from "@/lib/session";
import { arrive, dropVerifiers, go, goWrong, leave } from "../enter";

/** Google sends people back here with a code that works once, and only in the browser that started. */
export async function GET(request: Request) {
  if (!wired.google()) return go("/sign-in");
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  // Read first, because leave() clears it.
  const next = (await cookies()).get(NEXT_COOKIE)?.value;
  if (!code) return goWrong(params.get("error") === "access_denied" ? "cancelled" : "again", next);

  const { data, error } = await (await supabase()).auth.exchangeCodeForSession(code);
  // Another tab may have started later and still need its own, so they stay until someone gets in.
  if (error || !data.user) return goWrong("again", next);
  await dropVerifiers();
  const { id, email, email_confirmed_at, user_metadata } = data.user;
  if (!email || !email_confirmed_at) {
    await leave();
    return goWrong("unconfirmed", next);
  }
  try {
    return go(await arrive(id, email, user_metadata.full_name ?? user_metadata.name));
  } catch (e) {
    await leave();
    if (reason(e) !== "not_kiit") return goWrong("again", next);
    // asSystem: only the system may touch auth.users. Supabase made this account a second ago, and we don't keep strangers.
    await asSystem((tx) => tx`delete from auth.users u where u.id = ${id} and not exists (select from people_private where user_id = u.id)`).catch(() => {});
    return goWrong("not_kiit", next);
  }
}
