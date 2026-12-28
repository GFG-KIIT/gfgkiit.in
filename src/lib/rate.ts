import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { asSystem } from "./db";

/** Keyed with the database's own address, which holds a password and is always set where this runs. A plain hash of an IP can be reversed by trying them all. */
const hash = (text: string) => createHmac("sha256", `rate:${process.env.DATABASE_URL}`).update(text).digest("base64url").slice(0, 32);

/** Vercel overwrites these headers, so a visitor can't make one up. On a host that passes them through, check this first. */
export async function visitorIp() {
  const h = await headers();
  const ip = (h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim();
  // One home gets a whole /64 of IPv6, so count that as one visitor.
  return ip.includes(":") && !ip.includes(".") ? ip.split(":").slice(0, 4).join(":") : ip;
}

/** True while `who` has done `what` at most `max` times in this window. Only a keyed hash is stored, and the nightly job clears it. */
export async function allow(what: string, who: string, max: number, seconds: number): Promise<boolean> {
  // asSystem: nobody may read or write the counters themselves.
  const [row] = await asSystem((tx) => tx<{ fine: boolean }[]>`select app.rate_ok(${`${what}:${hash(who.toLowerCase())}`}, ${max}, ${seconds}) as fine`);
  return row.fine;
}
/** name+anything@ all lands in one inbox, so it counts as one address. */
export const inboxOf = (email: string) => email.replace(/\+[^@]*@/, "@");
export const MINUTE = 60, HOUR = 3600, DAY = 86400;
