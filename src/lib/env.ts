import "server-only";

/** What is wired up. Every part of the site asks here, and behaves honestly when something is missing: no database means the forms say they save nothing. */
const has = (...names: string[]) => names.every((n) => Boolean(process.env[n]));
const databaseHost = () => { try { return new URL(process.env.DATABASE_URL ?? "").hostname; } catch { return ""; } };

export const wired = {
  database: () => has("DATABASE_URL"),
  google: () => has("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "DATABASE_URL"),
  storage: () => has("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"),
  /** The site can send mail. By itself it only writes to the chapter: each contact message, and a summary in the morning. */
  mail: () => has("BREVO_API_KEY", "MAIL_FROM"),
  /** Also write to students: passes, reminders, results. Off, because 300 mails a day is less than one full hall. The team mails people itself, from the lists under Downloads. */
  mailsPeople: () => wired.mail() && process.env.MAIL_PEOPLE === "1",
  turnstile: () => has("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"),
  sheets: () => has("GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_SERVICE_ACCOUNT_KEY"),
  /**
   * A sign-in without Google and files on this disk, for a copy on your own computer only.
   * It needs DEV_SIGN_IN=1, a database on this machine, no hosting service in sight, and `next dev`. All four, or it's off.
   * To try a production build on your own computer: DEV_SIGN_IN=even-in-production npx next start -H 127.0.0.1
   */
  local: () => process.env.DEV_SIGN_IN === (process.env.NODE_ENV === "production" ? "even-in-production" : "1") && !process.env.VERCEL && ["localhost", "127.0.0.1", "::1", "[::1]"].includes(databaseHost()),
};
export const siteUrl = () => (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
