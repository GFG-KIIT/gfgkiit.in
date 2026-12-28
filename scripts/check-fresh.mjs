// What the very first visitor gets after a change. A retry would hide a stale page, so nothing here tries twice.
// Needs a production build (npm run dev never shows this) and the local database with test people.
// BASE=http://localhost:3100 node scripts/check-fresh.mjs
import { chromium } from "@playwright/test";
import postgres from "postgres";
const base = process.env.BASE ?? "http://localhost:3100";
const url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/gfgkiit";
if (![base, url].every((u) => ["localhost", "127.0.0.1"].includes(new URL(u).hostname))) throw new Error("only for a copy on this computer");
const sql = postgres(url, { max: 2, onnotice: () => {} });
let bad = 0;
const say = (ok, name, more = "") => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${name} ${ok ? "" : more}`); };
const mark = `zz-fresh-${Date.now()}`, day = 864e5;
const once = (path) => fetch(base + path, { redirect: "manual" }).then(async (r) => ({ status: r.status, to: r.headers.get("location"), text: await r.text() }));
const titleOf = (text) => /<title>([^<]*)/.exec(text)?.[1] ?? "";

const b = await chromium.launch({ channel: "chromium" });
const p = await (await b.newContext({ baseURL: base })).newPage();
p.setDefaultTimeout(12000);
const [known] = await sql`select e.id, e.slug, e.title from events e join albums a on a.event_id = e.id where e.slug = 'genesis-2k24'`;
const [photo] = await sql`select p.id, p.src from photos p join albums a on a.id = p.album_id where a.event_id = ${known.id} and not p.hidden order by p.sort limit 1`;
const file = photo.src.split("/").pop();
/** Opens an event's form and saves it as it is, which is the smallest real change the dashboard makes. */
const save = async (id) => {
  await p.goto(`/dashboard/events/${id}/edit`);
  await p.locator("main form button[type=submit]").first().click();
  await p.locator("main form [role=status], main [data-tone=ok]").filter({ hasText: /sav|publish/i }).first().waitFor().catch(() => p.waitForTimeout(1500));
};
try {
  await p.goto("/sign-in"); await p.fill("input[name=email]", "test-core-marketing@kiit.ac.in"); await p.press("input[name=email]", "Enter"); await p.waitForURL(/dashboard/);
  say((await once(`/memories/${known.slug}`)).text.includes(file), "the album has the photo to begin with");
  await sql`update photos set hidden = true where id = ${photo.id}`; await save(known.id);
  say(!(await once(`/memories/${known.slug}`)).text.includes(file), "a photo hidden after the build is gone for the first visitor");
  say(!(await once("/memories")).text.includes(file), "and from the list of albums");
  await save(known.id);
  say(!(await once(`/memories/${known.slug}`)).text.includes(file), "and doesn't come back with the next change");
  await sql`update photos set hidden = false where id = ${photo.id}`; await save(known.id);
  say((await once(`/memories/${known.slug}`)).text.includes(file), "shown again, the first visitor sees it");

  const [made] = await sql`insert into events (slug, title, kind, starts_at, ends_at, summary, state) values (${mark}, ${mark}, 'talk', ${new Date(Date.now() + day)}, ${new Date(Date.now() + day + 36e5)}, 'x', 'published') returning id`;
  await save(made.id);
  const first = await once(`/events/${mark}`);
  say(first.status === 200 && titleOf(first.text).includes(mark), "a new event's page has its own title on the first visit", `${first.status} ${titleOf(first.text)}`);
  await sql`update events set state = 'cancelled' where id = ${made.id}`; await save(known.id);
  say((await once(`/events/${mark}`)).text.includes("This event is cancelled"), "a cancelled event says so to the first visitor");
  await sql`update events set state = 'published' where id = ${made.id}`; await save(known.id);
  await sql`update events set starts_at = ${new Date(Date.now() - 2 * day)}, ends_at = ${new Date(Date.now() - day)} where id = ${made.id}`; await save(made.id);
  const album = await once(`/memories/${mark}`);
  say(album.status === 200 && titleOf(album.text).includes(mark), "a finished event's album opens on the first visit", `${album.status} ${titleOf(album.text)}`);
  await save(known.id);
  const again = await once(`/memories/${mark}`);
  say(again.status === 200 && titleOf(again.text).includes(mark), "and still does after another change", `${again.status} ${titleOf(again.text)}`);

  await sql`insert into drives (slug, title, opens_at, closes_at, domains, state) values (${mark}, ${mark}, ${new Date(Date.now() - day)}, ${new Date(Date.now() + day)}, '{web}', 'open')`;
  const drive = await once(`/join/${mark}`);
  say(drive.status === 200 && titleOf(drive.text).includes(mark), "a new recruitment drive opens on the first visit", `${drive.status} ${titleOf(drive.text)}`);
} catch (e) { say(false, "stopped early", e.message.split("\n")[0]); } finally {
  await sql`update photos set hidden = false where id = ${photo.id}`;
  await sql`delete from events where slug = ${mark}`; await sql`delete from drives where slug = ${mark}`; await sql`delete from history_log where label = ${mark}`;
  await b.close(); await sql.end();
}
console.log(bad ? `${bad} FAILED` : "every first visit is fresh");
process.exitCode = bad ? 1 : 0;
