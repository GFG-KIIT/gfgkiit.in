import "server-only";
import { cache } from "react";
import { asPublic } from "@/lib/db";
import { siteUrl, wired } from "@/lib/env";
import { allow, MINUTE, visitorIp } from "@/lib/rate";
import { tidyCode, type Certificate } from "./words";

export type Answer = { state: "real" | "revoked"; certificate: Certificate } | { state: "unknown" } | { state: "busy" } | { state: "off" };

/** One certificate, by its code. Nobody can list them. Remembered for the length of one request, so a page and its title count once. */
export const checkCertificate = cache(async (typed: string): Promise<Answer> => {
  if (!wired.database()) return { state: "off" };
  const code = tidyCode(typed);
  if (!code) return { state: "unknown" };
  const who = await visitorIp();
  // High, because a whole hall on campus wifi opens its certificates from one address.
  if (!(await allow("certificate", who, 600, 10 * MINUTE))) return { state: "busy" };
  const [row] = await asPublic((tx) => tx<{ found: Omit<Certificate, "code"> | null }[]>`select app.verify_certificate(${code}) as found`);
  // Misses are guesses, so those run out much sooner.
  if (!row.found) return { state: (await allow("certificate-miss", who, 30, 10 * MINUTE)) ? "unknown" : "busy" };
  return { state: row.found.revoked ? "revoked" : "real", certificate: { code, ...row.found } };
});

export const certificateUrl = (code: string) => `${siteUrl()}/certificates/${code}`;
/** For printing: nobody types https://. */
export const plainUrl = (url: string) => url.replace(/^https?:\/\//, "");
