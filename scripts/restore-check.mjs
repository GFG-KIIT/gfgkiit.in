// Proves a backup can be loaded: builds an empty database on this computer, loads the file, compares every count, and throws the database away.
//   node scripts/restore-check.mjs file.json.gz
//   node scripts/restore-check.mjs file.json.gz --keep     leaves the database there, to look inside
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import postgres from "postgres";

const [file, ...flags] = process.argv.slice(2);
const server = new URL(process.env.RESTORE_SERVER ?? "postgres://postgres:postgres@127.0.0.1:54329/postgres");
if (!file) { console.error("Use: node scripts/restore-check.mjs file.json.gz"); process.exit(1); }
if (!["127.0.0.1", "localhost"].includes(server.hostname)) { console.error("This only runs against a database on this computer."); process.exit(1); }

const name = `restore_check_${Date.now()}`;
const admin = postgres(server.href, { max: 1, onnotice: () => {} });
let sql;
try {
  const { at, migrations, counts, tables } = JSON.parse(gunzipSync(await readFile(file)).toString("utf8"));
  console.log("backup from", at);
  await admin.unsafe(`create database ${name}`);
  sql = postgres(Object.assign(new URL(server), { pathname: `/${name}` }).href, { max: 1, onnotice: () => {} });
  await sql.unsafe(await readFile("supabase/local/auth-stub.sql", "utf8"));
  await sql`create schema if not exists app`;
  // The database as it was that day: only the changes the backup knew about.
  for (const m of migrations) {
    if (!/^[\w.-]+\.sql$/.test(m)) throw new Error("that isn't one of our backups");
    await sql.unsafe(await readFile(`supabase/migrations/${m}`, "utf8"));
  }
  let wrong = 0;
  await sql.begin(async (tx) => {
    // Rows come table by table, so links and triggers wait. The links are checked below.
    await tx`set local session_replication_role = replica`;
    const here = (await tx`select tablename as name from pg_tables where schemaname = 'public'`).map((t) => t.name);
    for (const t of here) await tx`delete from public.${tx(t)}`;
    for (const t of Object.keys(tables)) {
      if (!here.includes(t)) { console.log("MISSING TABLE", t); wrong++; continue; }
      if (tables[t].length) await tx`insert into public.${tx(t)} overriding system value select * from jsonb_populate_recordset(null::public.${tx(t)}, ${JSON.stringify(tables[t])}::text::jsonb)`;
      const [{ n }] = await tx`select count(*)::int as n from public.${tx(t)}`;
      const good = n === counts[t] && n === tables[t].length;
      if (!good) wrong++;
      console.log(`${good ? "ok   " : "WRONG"} ${String(n).padStart(6)} of ${String(counts[t]).padStart(6)}  ${t}`);
    }
    // Numbered tables carry on after the last number.
    for (const { t, c } of await tx`select table_name as t, column_name as c from information_schema.columns where table_schema = 'public' and is_identity = 'YES'`)
      await tx`select setval(pg_get_serial_sequence(${`public.${t}`}, ${c}), (select coalesce(max(${tx(c)}), 0) + 1 from public.${tx(t)}), false)`;
  });
  const links = await sql`
    select c.conname as name, c.conrelid::regclass::text as child, c.confrelid::regclass::text as parent,
      (select array_agg(attname::text order by o) from unnest(c.conkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = c.conrelid and a.attnum = n) as cols,
      (select array_agg(attname::text order by o) from unnest(c.confkey) with ordinality k(n, o) join pg_attribute a on a.attrelid = c.confrelid and a.attnum = n) as keys
    from pg_constraint c where c.contype = 'f' and c.connamespace = 'public'::regnamespace and c.confrelid::regclass::text not like 'auth.%'`;
  for (const l of links) {
    const [{ n }] = await sql.unsafe(`select count(*)::int as n from ${l.child} c where ${l.cols.map((c) => `c."${c}" is not null`).join(" and ")} and not exists (select from ${l.parent} p where ${l.cols.map((c, i) => `p."${l.keys[i]}" = c."${c}"`).join(" and ")})`);
    if (n) { wrong++; console.log(`WRONG ${n} rows in ${l.child} point at nothing (${l.name})`); }
  }
  console.log(wrong ? `${wrong} things are wrong with this backup` : "This backup loads, and every count matches.");
  if (wrong) process.exitCode = 1;
} catch (e) { console.error("Could not load it:", e.message); process.exitCode = 1; }
await sql?.end();
if (flags.includes("--keep")) console.log(`Left in the database ${name}`);
else await admin.unsafe(`drop database if exists ${name} with (force)`);
await admin.end();
