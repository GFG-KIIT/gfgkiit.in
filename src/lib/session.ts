import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { DomainSlug } from "@/content/types";
import { type Access, atLeast, mayEnter, type RoomName } from "./access";
import { sessionCookie } from "./account";
import { asUser, type Tx } from "./db";
import { wired } from "./env";

export type Me = {
  personId: string;
  name: string;
  access: Access;
  domain: DomainSlug | null;
  /** student: has an account and nothing more. waiting: asked to be a member. approved: a member. */
  status: "new" | "student" | "waiting" | "approved" | "declined" | "alumni";
  avatar: string | null;
  /** The domains they look after as an admin. Empty for everybody else, and for the admin lead, who looks after them all. */
  assigned: string[];
  /** Usually contains the roll number. Show it to its owner only. */
  email: string;
};

export const LOCAL_COOKIE = "gfg-local-session";
const localKey = () => process.env.LOCAL_SESSION_KEY ?? "only-for-this-computer";
export const signLocal = (userId: string) => `${userId}.${createHmac("sha256", localKey()).update(userId).digest("hex")}`;
function readLocal(value?: string) {
  const [id, mac] = (value ?? "").split(".");
  if (!id || !mac) return null;
  const good = Buffer.from(signLocal(id).split(".")[1]), given = Buffer.from(mac);
  return good.length === given.length && timingSafeEqual(good, given) ? id : null;
}

/** Supabase's client for server code. Writing cookies fails while a page renders, which is fine: src/proxy.ts refreshes them. */
export async function supabase() {
  const jar = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: sessionCookie,
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch {} },
    },
  });
}

/** The signed-in account's id, proven by a signature and not just by the cookie being there. */
export const getUserId = cache(async (): Promise<string | null> => {
  if (!wired.database()) return null;
  const jar = await cookies();
  // Supabase looks at the clock and Postgres asks for random numbers. Next prepares pages ahead of a click with real cookies, and refuses both there.
  await io();
  if (wired.local()) {
    const id = readLocal(jar.get(LOCAL_COOKIE)?.value);
    if (id) return id;
  }
  if (!wired.google()) return null;
  const { data } = await (await supabase()).auth.getClaims();
  return data?.claims.sub ?? null;
});

/** Who is asking. Reads cookies, so call it inside <Suspense> or a route with `instant = false`. */
export const getMe = cache(async (): Promise<Me | null> => {
  const userId = await getUserId();
  if (!userId) return null;
  const [row] = await asUser(userId, (tx) => tx<Me[]>`
    select p.id as "personId", p.name, app.my_access() as access, p.domain, p.status, p.avatar, v.email,
      array(select a.domain from domain_admins a where a.person_id = p.id) as assigned
    from people p join people_private v on v.person_id = p.id where p.id = app.me()`);
  return row ?? null;
});

/** On a shared computer a page can stay open after someone else signs in. Forms that change your own things send `me`, whoever the page was drawn for, so they never land on the next person. */
export const drawnFor = (me: Me, data: FormData) => data.get("me") === me.personId;
export const SOMEONE_ELSE = "Someone else is signed in here now, so nothing was changed. Reload the page.";

/** For pages. Not signed in goes to sign-in and comes back; not allowed looks like a page that isn't there. */
export async function requireAccess(needed: Access, here = "/dashboard"): Promise<Me> {
  const me = await getMe();
  if (!me) redirect(`/sign-in?next=${encodeURIComponent(here)}`);
  if (!atLeast(me.access, needed)) notFound();
  return me;
}

/** The same for one room of the dashboard, and everything inside it: only the roles whose job it is, as listed in access.ts. */
export async function requireRoom(room: RoomName, here = `/dashboard/${room}`): Promise<Me> {
  const me = await requireAccess("member", here);
  if (!mayEnter(me, room)) notFound();
  return me;
}

/** Runs database work as the signed-in person, so the database's own rules decide. Throws "sign_in_needed" when nobody is. */
export async function asMe<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  const userId = await getUserId();
  if (!userId) throw Object.assign(new Error("sign_in_needed"), { code: "P0001" });
  return asUser(userId, work);
}
