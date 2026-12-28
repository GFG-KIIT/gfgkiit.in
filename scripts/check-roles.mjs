// Opens every room of the dashboard as every role, and checks that each one gets its own job and nothing else.
// What everybody should get is written out here on purpose, apart from src/lib/access.ts, so a slip there doesn't pass.
// Needs the local database with test people. Not at the same time as check-flows, which moves the same test admin around.
// BASE=http://localhost:3100 node scripts/check-roles.mjs
import postgres from "postgres";
const base = process.env.BASE ?? "http://localhost:3000";
const url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/gfgkiit";
if (![base, url].every((u) => ["localhost", "127.0.0.1"].includes(new URL(u).hostname))) throw new Error("only for a copy on this computer");
const sql = postgres(url, { max: 2, onnotice: () => {} });
let bad = 0, good = 0;
const say = (ok, name, more = "") => { if (ok) good++; else { bad++; console.log("FAIL", name, more); } };

const top = ["vice", "president"], hosts = ["lead", "core", ...top], webHosts = hosts, everyone = ["member", "admin", "adminLead", "lead", "otherLead", "core", ...top];
const leads = ["adminLead", "lead", "otherLead", ...top];
const people = { member: "test-member-web", admin: "test-member-administration", adminLead: "test-lead-administration", lead: "test-lead-web", otherLead: "test-lead-ai-ml", core: "test-core-marketing", vice: "test-vice-marketing", president: "test-president-web" };
const allHosts = ["lead", "otherLead", "core", ...top], site = ["core", ...top];

const mark = `zz-roles-${Date.now()}`, day = 864e5, at = (n) => new Date(Date.now() + n * day);
const made = {};
/** Takes away everything this check ever made, also what a run that was cut off left behind. */
async function clean() {
  const all = "zz-roles-%";
  const ids = (await sql`select id from bills where title like ${all} union all select id from sponsors where name like ${all} union all select id from drives where slug like ${all} union all select id from messages where name like ${all}
    union all select id from tasks where title like ${all} union all select id from meetings where title like ${all} union all select id from events where title like ${all} union all select id from people where name like ${all}`).map((r) => r.id);
  await sql`delete from bills where title like ${all}`; await sql`delete from sponsors where name like ${all}`; await sql`delete from drives where slug like ${all}`; await sql`delete from messages where name like ${all}`;
  await sql`delete from tasks where title like ${all}`; await sql`delete from meetings where title like ${all}`; await sql`delete from events where title like ${all}`; await sql`delete from people where name like ${all}`;
  await sql`delete from history_log where label like ${all} or row_id = any(${ids})`;
}
await clean();
try {
  // One thing of each kind, all of it web's or the whole chapter's.
  [made.event] = await sql`insert into events (slug, title, kind, domain, starts_at, ends_at, summary, state) values (${mark}, ${mark}, 'talk', 'web', ${at(3)}, ${at(4)}, 'x', 'draft') returning id, slug`;
  [made.over] = await sql`insert into events (slug, title, kind, domain, starts_at, ends_at, summary, state) values (${`${mark}-over`}, ${mark}, 'talk', 'web', ${at(-900)}, ${at(-899)}, 'x', 'published') returning id, slug`;
  [made.meeting] = await sql`insert into meetings (title, domain, starts_at) values (${mark}, 'web', ${at(2)}) returning id`;
  [made.task] = await sql`insert into tasks (title, domain) values (${mark}, 'web') returning id`;
  [made.bill] = await sql`insert into bills (title, amount_paise, spent_on) values (${mark}, 100, '2026-01-01') returning id`;
  [made.sponsor] = await sql`insert into sponsors (name) values (${mark}) returning id`;
  [made.drive] = await sql`insert into drives (slug, title, opens_at, closes_at, domains, state) values (${mark}, ${mark}, ${at(-9)}, ${at(-8)}, '{web}', 'closed') returning id, slug`;
  [made.message] = await sql`insert into messages (topic, name, email, body) values ('other', ${mark}, 'zz@example.com', 'x') returning id`;
  [made.person] = await sql`insert into people (name, domain, status) values (${mark}, 'web', 'waiting') returning id`;
  const [boss] = await sql`select person_id as id from people_private where email = 'test-president-web@kiit.ac.in'`;

  const had = (await sql`select a.domain from domain_admins a join people_private v on v.person_id = a.person_id where v.email = 'test-member-administration@kiit.ac.in'`).map((r) => r.domain);
  const webCare = [...(had.includes("web") ? ["admin"] : []), "adminLead", "lead", ...top];
  const e = `events/${made.event.id}`, d = `recruitment/${made.drive.slug}`;
  /** Address in the dashboard, and who gets in. */
  const rooms = [
    ["", everyone], ["tasks", everyone], ["meetings", everyone],
    ["events", allHosts], ["events/new", allHosts], [e, webHosts], [`${e}/edit`, webHosts], [`${e}/copy`, webHosts],
    ["scan", allHosts], ["photos", allHosts], ["photos/new", site], [`photos/${made.over.id}`, webHosts], ["certificates", allHosts], [`certificates/${made.over.slug}`, webHosts], [`certificates/${made.over.slug}/new`, webHosts],
    ["meetings/new", ["adminLead", "lead", "otherLead", "core", ...top, ...(had.length ? ["admin"] : [])]], [`meetings/${made.meeting.id}`, ["member", ...webCare]], [`tasks/${made.task.id}`, ["member", ...webCare]],
    ["domains", ["admin", ...leads]], ["domains/web", webCare], ["domains/ai-ml", ["adminLead", "otherLead", ...top, ...(had.includes("ai-ml") ? ["admin"] : [])]],
    ["people", leads], [`people/${made.person.id}`, ["lead", ...top]], ["people/add", top], ["people/add-many", top],
    ["recruitment", leads], ["recruitment/new", top], [d, leads], [`${d}/settings`, top], [`${d}/results`, leads], [`${d}/interviews`, leads],
    ["messages", site], [`messages/${made.message.id}`, site], ["content", site], ["content/goals", site], ["content/numbers", site], ["content/companies", site], ["content/companies/new", site], ["content/alumni/new", site],
    ["sponsors", top], [`sponsors/${made.sponsor.id}`, top], ["sponsors/promises", top], ["money", top], ["money/add", top], ["money/chapter", top], [`money/events/${made.over.slug}`, top], [`money/bills/${made.bill.id}`, top],
    ["history", top], ["downloads", top], ["handover", ["president"]],
  ];
  /** Downloads, and doors that aren't pages. These answer with a status. */
  const files = [[`events/${made.over.id}/rsvps.csv`, webHosts], ["downloads/bills.csv", top], ["downloads/everything.xlsx", top], ["downloads/people.csv", top], ["downloads/rsvps.csv", top], ["downloads/applications.csv", top], ["downloads/events.csv", top], ["downloads/sponsors.csv", top], ["downloads/messages.csv", site], ["downloads/certificates.csv", allHosts], ["downloads/nothing.csv", []], [`${d}/download`, leads], [`meetings/${made.meeting.id}/calendar`, ["member", ...webCare]]];
  const menu = {
    member: ["Tasks", "Meetings"], admin: ["Tasks", "Meetings", "Domains"], adminLead: ["Tasks", "Meetings", "Domains", "People", "Recruitment"],
    lead: ["Events", "Scan passes", "Photos", "Certificates", "Tasks", "Meetings", "Domains", "People", "Recruitment"], core: ["Events", "Scan passes", "Photos", "Certificates", "Tasks", "Meetings", "Messages", "Site content"],
    vice: ["Events", "Scan passes", "Photos", "Certificates", "Tasks", "Meetings", "Domains", "People", "Recruitment", "Messages", "Site content", "Sponsors", "Money", "Downloads", "Change history"],
  };
  menu.otherLead = menu.lead; menu.president = [...menu.vice.slice(0, -1), "Handover", "Change history"];

  await Promise.all(Object.entries(people).map(async ([who, name]) => {
    const enter = await fetch(`${base}/auth/local`, { method: "POST", redirect: "manual", headers: { Origin: base, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/x-www-form-urlencoded" }, body: `email=${name}%40kiit.ac.in` });
    const cookie = enter.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !c.endsWith("=")).join("; ");
    const get = (path) => fetch(`${base}/dashboard${path ? `/${path}` : ""}`, { headers: { cookie }, redirect: "manual" });
    for (const [path, list] of rooms) {
      const r = await get(path), text = await r.text();
      // A page streams, so a refusal arrives as a mark in it and not as a status.
      const shut = r.status === 404 || text.includes("NEXT_HTTP_ERROR_FALLBACK;404"), broke = r.status >= 500 || /data-dgst="(?!NEXT_HTTP_ERROR_FALLBACK;404|NEXT_REDIRECT|BAILOUT)/.test(text);
      const sent = r.status >= 300 && r.status < 400;
      say(!broke && (list.includes(who) ? !shut : shut), `${who} at /dashboard/${path.replace(mark, "…")}: should be ${list.includes(who) ? "open" : "shut"}`, `${r.status}${sent ? ` to ${r.headers.get("location")}` : ""} ${broke ? "broke" : shut ? "shut" : "open"}`);
      // Whatever the screen shows, nothing of a shut room may be in the answer. Its address is, because we asked for it.
      if (!list.includes(who)) say(!text.replaceAll(new RegExp(`${mark}(-over)?(?=[/"\\\\?])`, "g"), "").includes(mark), `${who} at /dashboard/${path.replace(mark, "…")}: something of it leaked`);
      if (path === "") {
        const nav = /<nav[^>]*aria-label="Dashboard"[\s\S]*?<\/nav>/.exec(text)?.[0] ?? "";
        const links = [...nav.matchAll(/<a[^>]*href="\/dashboard\/[^"]*"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => m[1].replace(/<[^>]*>/g, "").trim());
        say(JSON.stringify(links) === JSON.stringify(menu[who]), `${who}'s menu`, links.join(", "));
      }
    }
    for (const [path, list] of files) { const r = await get(path); say(list.includes(who) ? r.status === 200 : r.status === 404, `${who} downloading ${path.replace(mark, "…")}: should ${list.includes(who) ? "work" : "be refused"}`, String(r.status)); }
    const door = await fetch(`${base}/dashboard/scan/door`, { method: "POST", headers: { cookie, Origin: base, "Sec-Fetch-Site": "same-origin", "Content-Type": "application/json" }, body: JSON.stringify({ do: "scan", event: made.over.id, code: "nope" }) });
    say(webHosts.includes(who) ? door.status === 200 : door.status === 403, `${who} at the door of a web event`, String(door.status));
    if (who === "vice") { const r = await (await get(`people/${boss.id}`)).text(); say(!r.includes("Change access"), "the vice president has no button to change the president's access"); }
  }));
  const stranger = await fetch(`${base}/dashboard/money`, { redirect: "manual" });
  say(stranger.status === 307 || (await stranger.text()).includes("/sign-in"), "a stranger is sent to sign in", String(stranger.status));
} catch (e) { bad++; console.log("FAIL stopped early:", e); } finally {
  await clean();
  await sql.end();
}
console.log(bad ? `${bad} FAILED, ${good} ok` : `all ${good} checks ok: every role gets its own rooms and nothing else`);
process.exitCode = bad ? 1 : 0;
