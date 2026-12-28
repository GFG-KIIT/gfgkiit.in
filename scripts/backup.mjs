// A copy of the whole database, made by hand. The same file the nightly job makes.
//   node scripts/backup.mjs                         the local test copy
//   DATABASE_URL=... node scripts/backup.mjs        the live one
//   node scripts/backup.mjs somewhere/file.json.gz
// The file holds names, emails and RSVPs. Keep it private, and delete it when you don't need it.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import postgres from "postgres";
import { dump } from "../src/app/api/cron/nightly/dump.mjs";

const sql = postgres(process.env.DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/gfgkiit", { prepare: false, max: 1, connect_timeout: 10, onnotice: () => {} });
const path = resolve(process.argv[2] ?? `.local-files/backups/gfgkiit-${new Date().toISOString().slice(0, 16).replace(":", "")}.json.gz`);
try {
  const { file, counts } = await sql.begin((tx) => dump(tx));
  await mkdir(dirname(path), { recursive: true });
  // Only you can read it, and an older file is never written over.
  await writeFile(path, file, { mode: 0o600, flag: "wx" });
  console.log(Object.entries(counts).map(([name, n]) => `${String(n).padStart(6)}  ${name}`).join("\n"));
  console.log(`saved ${path} (${Math.ceil(file.length / 1024)} KB). Check it with: node scripts/restore-check.mjs ${path}`);
} catch (e) { console.error(e.code === "EEXIST" ? `${path} is already there` : e.message); process.exitCode = 1; }
await sql.end();
