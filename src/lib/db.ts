import "server-only";
import postgres, { type TransactionSql } from "postgres";

/**
 * Three ways in, and the difference matters:
 *   asPublic   what a stranger may read
 *   asPerson   what this signed-in person may do; row level security decides
 *   asSystem   everything. Only for work no person does: sign-in, the contact form, mail, the nightly job
 * Use asSystem only after checking who is asking, and say why in a comment.
 */
export type Tx = TransactionSql;
const shared = globalThis as typeof globalThis & { gfgSql?: postgres.Sql };
function sql() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  // After an outage the driver would wait up to 20 seconds before it looks again, and every page waits with it. Two is enough.
  const backoff = (tries: number) => (0.5 + Math.random() / 2) * Math.min(3 ** tries / 100, 2);
  // prepare: false, because Supabase's pooler hands each transaction to a different connection.
  return (shared.gfgSql ??= postgres(process.env.DATABASE_URL, { prepare: false, max: 8, idle_timeout: 20, connect_timeout: 10, backoff, onnotice: () => {} }));
}

/** Postgres puts the offending values in `detail` ("Key (email)=(…)"), and Next logs whole errors. Names and addresses stay out of the logs. */
async function run<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return (await sql().begin(work)) as T;
  } catch (error) {
    if (error && typeof error === "object") for (const key of ["detail", "where", "query", "parameters", "args"]) Reflect.deleteProperty(error, key);
    throw error;
  }
}
export const asSystem = run;
export const asPublic = <T>(work: (tx: Tx) => Promise<T>) => run(async (tx) => { await tx`set local role anon`; return work(tx); });
export const asUser = <T>(userId: string, work: (tx: Tx) => Promise<T>) =>
  run(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: "authenticated" })}, true)`;
    await tx`set local role authenticated`;
    return work(tx);
  });

/** The word a database rule raised, such as "event_closed". Anything unexpected comes back as "unknown". */
export function reason(error: unknown): string {
  const e = error as { code?: string; message?: string } | null;
  if (e?.code === "P0001" && /^[a-z_]+$/.test(e.message ?? "")) return e.message!;
  if (e?.code === "42501") return "not_allowed";
  if (e?.code === "23505") return "duplicate";
  if (e?.code === "23514" || e?.code === "22001") return "invalid";
  return "unknown";
}
