// Fills a practice database, downloads every list as the president, opens the Excel file, and runs the nightly job to see which mails leave.
// Needs the local database with test people, and CRON_SECRET the same as the site's.
// BASE=http://localhost:3100 CRON_SECRET=x node scripts/check-lists.mjs
import { inflateRawSync } from "node:zlib";
import postgres from "postgres";
const base = process.env.BASE ?? "http://localhost:3000", url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/gfgkiit";
if (![base, url].every((u) => ["localhost", "127.0.0.1"].includes(new URL(u).hostname))) throw new Error("only for a copy on this computer");
const sql = postgres(url, { max: 2, onnotice: () => {} });
let bad = 0;
const say = (ok, name, more = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, ok ? "" : more); };
const enter = async (name) => {
  const r = await fetch(`${base}/auth/local`, { method: "POST", redirect: "manual", headers: { Origin: base, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/x-www-form-urlencoded" }, body: `email=${name}%40kiit.ac.in` });
  const cookie = r.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !c.endsWith("=")).join("; ");
  return (path) => fetch(`${base}/dashboard/${path}`, { headers: { cookie }, redirect: "manual" });
};
/** The files in a zip, read from the list at its end, the way Excel does. */
function unzip(b) {
  const end = b.lastIndexOf("PK\x05\x06"), files = {};
  for (let i = 0, at = b.readUInt32LE(end + 16); i < b.readUInt16LE(end + 10); i++) {
    const packed = b.readUInt32LE(at + 20), size = b.readUInt32LE(at + 24), long = b.readUInt16LE(at + 28), local = b.readUInt32LE(at + 42);
    const from = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28), text = inflateRawSync(b.subarray(from, from + packed));
    if (text.length !== size) throw new Error("wrong size");
    files[b.toString("utf8", at + 46, at + 46 + long)] = text.toString("utf8");
    at += 46 + long;
  }
  return files;
}
const mark = `zz-lists-${Date.now()}`, nasty = '=HYPERLINK("http://x","<b>&\u0007अ")', made = [];
try {
  const tomorrow = "(now() at time zone 'Asia/Kolkata')::date + 1 + time '17:00'";
  const [e] = await sql`insert into events (slug, title, kind, starts_at, ends_at, summary, state) values (${mark}, ${mark}, 'talk', (${sql.unsafe(tomorrow)}) at time zone 'Asia/Kolkata', ((${sql.unsafe(tomorrow)}) at time zone 'Asia/Kolkata') + interval '2 hours', 'x', 'published') returning id`;
  for (let i = 0; i < 12; i++) await sql`insert into rsvps (event_id, name, email, branch, status) values (${e.id}, ${`Asha ${i}`}, ${`${mark}-${i}@kiit.ac.in`}, ${nasty}, ${i < 10 ? "going" : i < 11 ? "waitlist" : "cancelled"})`;
  await sql`select app.queue_mail(${`${mark}@kiit.ac.in`}, 'rsvp_going', '{}', ${mark})`;
  await sql`insert into messages (topic, name, email, body) values ('other', ${mark}, 'zz@example.com', ${nasty})`;
  const get = await enter("test-president-web"), lead = await enter("test-lead-web");
  const list = async (path) => { const r = await get(path); return { status: r.status, type: r.headers.get("content-type"), file: r.headers.get("content-disposition"), text: await r.text() }; };
  const people = await list("downloads/people.csv"), team = await list("downloads/people.csv?show=team"), rsvps = await list("downloads/rsvps.csv"), messages = await list("downloads/messages.csv");
  say(people.text.includes("test-member-web@kiit.ac.in") && people.text.includes('"First name"'), "people come with their emails", people.text.slice(0, 300));
  say(team.text.includes("test-lead-web@") && !team.text.includes("test-member-web@"), "a list can be only the team", team.text.slice(0, 300));
  say(rsvps.text.split(mark + "-").length === 13, "every RSVP is in it", rsvps.text.split(mark + "-").length);
  say(!/(^|,)"=/m.test(messages.text) && messages.text.includes('"\'=HYPERLINK'), "a formula becomes text", messages.text.slice(0, 300));
  const page = await (await get(`events/${e.id}`)).text();
  say(page.includes(`${mark}-0@kiit.ac.in, `) && /these (<!-- -->)?11(<!-- -->)? people/.test(page), "the event shows the addresses to write to");
  const r = await get("downloads/everything.xlsx"), book = unzip(Buffer.from(await r.arrayBuffer()));
  const names = [...book["xl/workbook.xml"].matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]);
  say(names.join() === "People,RSVPs,Certificates,Applications,Messages,Sponsors,Bills,Events", "the workbook has a tab for each list", names.join());
  const all = Object.values(book).join("");
  say(all.includes("=HYPERLINK(&quot;http://x&quot;,&quot;&lt;b&gt;&amp;अ&quot;)") && !all.includes("<f>") && !all.includes("\u0007"), "and strange text is safe in it");
  if (process.env.SAVE) await (await import("node:fs/promises")).writeFile(process.env.SAVE, Buffer.from(await (await get("downloads/everything.xlsx")).arrayBuffer()));
  say((await lead("downloads/people.csv")).status === 404 && (await lead("downloads/everything.xlsx")).status === 404, "a lead gets neither");
  say((await fetch(`${base}/dashboard/downloads/people.csv`)).status === 404, "and a stranger gets nothing");

  await sql`delete from mail_queue where dedupe_key like 'summary:%'`;
  const night = () => fetch(`${base}/api/cron/nightly`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }).then((x) => x.json());
  const done = await night(), again = await night();
  say(done.summary === "queued" && done.reminders === "off", "the morning summary goes to the chapter, and no reminders to students", JSON.stringify(done));
  const mails = await sql`select kind, to_email, sent_at is not null as sent, payload from mail_queue where created_at > now() - interval '1 minute' or dedupe_key = ${mark}`;
  say(mails.length === 1 && mails[0].kind === "daily_summary" && mails[0].sent && again.mail?.sent === 0, "it goes once, and mail for a student is dropped", JSON.stringify([mails.map((m) => m.kind), again]));
  say(!JSON.stringify(mails[0]?.payload ?? "").includes("@"), "with nobody's address in it");
} finally {
  await sql`delete from rsvps where email like ${mark + "%"}`; await sql`delete from events where slug = ${mark}`; await sql`delete from messages where name = ${mark}`; await sql`delete from mail_queue where dedupe_key = ${mark}`; await sql`delete from history_log where label = ${mark}`;
  await sql.end();
}
console.log(bad ? `${bad} FAILED` : "every list and mail is right");
process.exitCode = bad ? 1 : 0;
