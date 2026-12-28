import { cookies } from "next/headers";
import { sameOrigin } from "@/lib/account";
import { asSystem, reason } from "@/lib/db";
import { wired } from "@/lib/env";
import { LOCAL_COOKIE, signLocal } from "@/lib/session";
import { arrive, go, goWrong, remember } from "../enter";

/** Sign-in for a copy on your own computer: believes any address you type. On a real site this address doesn't exist. */
export async function POST(request: Request) {
  if (!wired.local()) return new Response("Not found", { status: 404 });
  if (!sameOrigin(request.headers)) return new Response("Not allowed", { status: 403 });
  const data = await request.formData();
  const next = data.get("next");
  const email = String(data.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@([a-z0-9-]+\.)?kiit\.ac\.in$/.test(email)) return goWrong("not_kiit", next);
  await remember(next);
  try {
    // asSystem: stands in for Supabase, which makes this row on the real site.
    const [user] = await asSystem((tx) => tx<{ id: string }[]>`insert into auth.users (email) values (${email}) on conflict (email) do update set email = excluded.email returning id`);
    const to = await arrive(user.id, email, "");
    (await cookies()).set(LOCAL_COOKIE, signLocal(user.id), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 86400 });
    return go(to);
  } catch (e) {
    return goWrong(reason(e) === "not_kiit" ? "not_kiit" : "again", next);
  }
}
