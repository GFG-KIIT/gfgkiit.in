// The whole database as one compressed JSON file. Used by the nightly job and by scripts/backup.mjs, so both make the same file.
import { promisify } from "node:util";
import { gzip } from "node:zlib";

/**
 * Give it a fresh transaction: it asks for one fixed view of the data, and that has to be the first thing said.
 * Postgres writes each row as JSON and we pass it on as text, so no number or time is rounded on the way.
 * @param {import("postgres").TransactionSql} tx
 * @returns {Promise<{ file: Buffer, counts: Record<string, number> }>}
 */
export async function dump(tx) {
  await tx`set transaction isolation level repeatable read, read only`;
  const names = await tx`select tablename as name from pg_tables where schemaname = 'public' order by 1`;
  const migrations = await tx`select name from app.migrations order by name`;
  /** @type {Record<string, number>} */
  const counts = {};
  const parts = [];
  for (const { name } of names) {
    const rows = await tx`select to_jsonb(t)::text as row from public.${tx(name)} t`;
    counts[name] = rows.length;
    parts.push(`${JSON.stringify(name)}:[${rows.map((r) => r.row).join(",\n")}]`);
  }
  const text = `{"version":1,"at":${JSON.stringify(new Date().toISOString())},"migrations":${JSON.stringify(migrations.map((m) => m.name))},"counts":${JSON.stringify(counts)},"tables":{${parts.join(",\n")}}}`;
  return { file: await promisify(gzip)(text, { level: 9 }), counts };
}
