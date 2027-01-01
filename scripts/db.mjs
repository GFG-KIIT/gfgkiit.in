// The database, from the command line. DATABASE_URL picks which one; without it, the local test copy.
//   node scripts/db.mjs migrate              apply new files from supabase/migrations
//   node scripts/db.mjs seed                 copy the real events, albums, goals and companies from src/content (never the samples)
//   node scripts/db.mjs president you@kiit.ac.in "Your Name"
//   node scripts/db.mjs president gfg.cse@kiit.ac.in "GFG KIIT" "Chapter account"   a shared mailbox: same access, never shown on the members page
//   node scripts/db.mjs test-people          local copy only: one test account for each level
//   node scripts/db.mjs reset                local copy only: wipe and rebuild
import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";
const url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/gfgkiit";
const local = ["127.0.0.1", "localhost"].includes(new URL(url).hostname);
const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });
const [command, ...rest] = process.argv.slice(2);

async function migrate() {
  if (local) await sql.unsafe(await readFile("supabase/local/auth-stub.sql", "utf8"));
  await sql`create schema if not exists app`;
  await sql`create table if not exists app.migrations (name text primary key, at timestamptz not null default now())`;
  for (const name of (await readdir("supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    if ((await sql`select 1 from app.migrations where name = ${name}`).length) continue;
    const text = await readFile(`supabase/migrations/${name}`, "utf8");
    await sql.begin(async (tx) => { await tx.unsafe(text); await tx`insert into app.migrations (name) values (${name})`; });
    console.log("applied", name);
  }
}

/** Some Node builds can't read TypeScript, so turn the content files into plain JavaScript first. They only import types. */
async function content(file) {
  const { default: ts } = await import("typescript");
  const { outputText } = ts.transpileModule(await readFile(file, "utf8"), { compilerOptions: { module: "ESNext", target: "ES2022" } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

async function seed() {
  const { events } = await content("src/content/events.ts");
  const { photos, extraAlbums } = await content("src/content/albums.ts");
  const { companies } = await content("src/content/alumni.ts");
  const { goals, product } = await content("src/content/story.ts");
  await sql.begin(async (tx) => {
    // One that is still ahead waits, hidden, for the president's switch.
    for (const e of events) {
      const [row] = await tx`insert into events ${tx({ slug: e.slug, title: e.title, kind: e.kind, domain: e.domain ?? null, starts_at: e.startsAt, ends_at: e.endsAt, precision: e.precision ?? null, venue: e.venue ?? null, summary: e.summary, details: e.details ?? [], bring: e.bring ?? [], schedule: tx.json(e.schedule ?? []), seats: e.seats ?? null, link_label: e.link?.label ?? null, link_href: e.link?.href ?? null, state: Date.parse(e.startsAt) > Date.now() ? "draft" : "published" })} on conflict (slug) do nothing returning id`;
      if (row && photos[e.slug]?.length) await album(tx, { slug: e.slug, title: e.title, event_id: row.id }, photos[e.slug]);
    }
    for (const [i, a] of extraAlbums.entries()) await album(tx, { slug: a.slug, title: a.title, date_label: a.date ?? null, place: a.place ?? null, text: a.text, sort: i }, a.photos);
    for (const [i, c] of companies.entries()) await tx`insert into companies ${tx({ ...c, sort: i })} on conflict (name) do nothing`;
    await tx`insert into site_blocks (key, value) values ('goals', ${tx.json(goals)}), ('product_numbers', ${tx.json(product.numbers)}) on conflict (key) do nothing`;
  });
  console.log("seeded", events.length, "events");
}
async function album(tx, row, list) {
  const [made] = await tx`insert into albums ${tx(row)} on conflict (slug) do nothing returning id`;
  if (made && list.length) await tx`insert into photos ${tx(list.map((p, i) => ({ album_id: made.id, src: p.src, width: p.width, height: p.height, alt: p.alt, caption: p.caption ?? null, sort: i })))}`;
}

/** The first president can't be approved by anyone, so they start here. They get in by signing in with this address. */
async function president([email, name, title = "President"]) {
  if (!email || !name) throw new Error('Use: node scripts/db.mjs president you@kiit.ac.in "Your Name"');
  await sql.begin(async (tx) => {
    const [known] = await tx`select person_id from people_private where email = ${email.toLowerCase()}`;
    if (known) await tx`update people set access = 'president', status = 'approved', role_title = ${title}, sort = 1 where id = ${known.person_id}`;
    else {
      const [p] = await tx`insert into people (name, access, status, role_title, sort) values (${name}, 'president', 'approved', ${title}, 1) returning id`;
      await tx`insert into people_private (person_id, email) values (${p.id}, ${email.toLowerCase()})`;
    }
  });
  console.log("done. Sign in with that address.");
}

/** Local copy only: one account for each level, plainly named as tests. Sign in at /sign-in with these addresses. */
async function testPeople() {
  if (!local) throw new Error("test people only belong on the local copy");
  const list = [["president", "web"], ["vice_president", "marketing"], ["core", "marketing"], ["lead", "administration"], ["member", "administration"], ["lead", "web"], ["lead", "ai-ml"], ["lead", "sponsorships"], ["member", "web"], ["member", "ai-ml"]];
  for (const [access, domain] of list) {
    const level = access.replace("_president", ""), email = `test-${level}-${domain}@kiit.ac.in`;
    await sql.begin(async (tx) => {
      if ((await tx`select 1 from people_private where email = ${email}`).length) return;
      const [user] = await tx`insert into auth.users (email) values (${email}) returning id`;
      const role = { president: "President", vice_president: "Vice president", core: "Events head", lead: `${domain} lead`, member: "Member" }[access];
      const [p] = await tx`insert into people (name, access, status, role_title, domain, year, sort) values (${`Test ${level} ${domain}`}, ${access}, 'approved', ${role}, ${domain}, 3, 50) returning id`;
      await tx`insert into people_private (person_id, user_id, email) values (${p.id}, ${user.id}, ${email})`;
    });
    console.log(email);
  }
}

async function reset() {
  if (!local) throw new Error("reset only works on the local copy");
  await sql.unsafe("drop schema if exists app, public, auth cascade; create schema public; grant usage on schema public to public;");
  await migrate();
}

try {
  await { migrate, seed, reset, "test-people": testPeople, president: () => president(rest) }[command]?.() ?? (command || console.log("migrate | seed | president | test-people | reset"));
} catch (e) { console.error(e.message); process.exitCode = 1; }
await sql.end();
