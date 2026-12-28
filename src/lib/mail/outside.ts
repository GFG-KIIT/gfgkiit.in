import "server-only";
import { wired } from "../env";

/**
 * Where another company's server lives. A copy on your own computer can point it at a fake one for testing, and only at this machine:
 * FAKE_BREVO, FAKE_GOOGLE_TOKEN and FAKE_GOOGLE_SHEETS. A real site ignores all three.
 */
export function outside(real: string, fake: "FAKE_BREVO" | "FAKE_GOOGLE_TOKEN" | "FAKE_GOOGLE_SHEETS") {
  const other = wired.local() ? process.env[fake] : undefined;
  return other && /^http:\/\/(127\.0\.0\.1|localhost):\d+(\/|$)/.test(other) ? other.replace(/\/$/, "") : real;
}
