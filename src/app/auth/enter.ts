import "server-only";
import { cookies } from "next/headers";
import { NEXT_COOKIE, safeNext, tidyName } from "@/lib/account";
import { asSystem } from "@/lib/db";
import { wired } from "@/lib/env";
import { LOCAL_COOKIE, supabase } from "@/lib/session";

/** Keep these in step with the messages in sign-in/page.tsx. */
export type Problem = "not_kiit" | "again" | "cancelled" | "unconfirmed";

/** 303 turns the form's POST into a GET. The path stays relative, so it works behind any host. */
export const go = (path: string) => new Response(null, { status: 303, headers: { Location: path, "Cache-Control": "private, no-store" } });
/** `next` is where they were going, so the second try still ends there. */
export const goWrong = (problem: Problem, next?: unknown) => {
  const path = safeNext(next);
  return go(`/sign-in?problem=${problem}${path ? `&next=${encodeURIComponent(path)}` : ""}`);
};

const brief = { httpOnly: true, sameSite: "lax", path: "/", maxAge: 30 * 60 } as const;
/** Kept in cookies and not in the address, so Supabase needs to allow only one callback address. */
export async function remember(next: unknown) {
  const jar = await cookies();
  const path = safeNext(next);
  if (path) jar.set(NEXT_COOKIE, path, brief);
  else jar.delete(NEXT_COOKIE);
}

/** Finds or makes the person behind a confirmed address, and says where they go now. Throws "not_kiit". */
export async function arrive(userId: string, email: string, name: unknown) {
  // asSystem: this is the moment an account becomes a person, so there is nobody to act as yet.
  const { status, runs } = await asSystem(async (tx) => {
    const [{ id }] = await tx<{ id: string }[]>`select app.arrive(${userId}, ${email}, ${tidyName(name)}) as id`;
    const [person] = await tx<{ status: string; runs: boolean }[]>`select status, status = 'approved' and access >= 'lead' as runs from people where id = ${id}`;
    return person;
  });
  if (status === "new") return "/welcome";
  const jar = await cookies();
  const next = safeNext(jar.get(NEXT_COOKIE)?.value);
  jar.delete(NEXT_COOKIE);
  // Whoever runs the chapter came to work. Everyone else came for their pass.
  return next ?? (runs ? "/dashboard" : "/me");
}

/** Supabase leaves its one-time secrets behind, one for every sign-in that was started. They're used up by now. */
export async function dropVerifiers() {
  const jar = await cookies();
  for (const { name } of jar.getAll()) if (name.endsWith("-code-verifier")) jar.delete(name);
}

/** Signs out on this device. The cookies go even if Supabase can't be reached. */
export async function leave() {
  if (wired.google()) await (await supabase()).auth.signOut({ scope: "local" }).catch(() => {});
  const jar = await cookies();
  for (const { name } of jar.getAll()) if (name === LOCAL_COOKIE || name === NEXT_COOKIE || name.startsWith("sb-")) jar.delete(name);
}
