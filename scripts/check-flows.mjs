// The whole story on a local copy, in a real browser: account, apply, approve, meet, write minutes, book the last seat, waitlist, cancel, scan, certificate, photos, message, leave.
// Run it last: it removes its event straight from the database, so cached public pages may show it for up to an hour. A new build clears that.
// Needs the local database with test people. BASE=http://localhost:3100 node scripts/check-flows.mjs
import { chromium } from "@playwright/test";
import postgres from "postgres";
import sharp from "sharp";
const base = process.env.BASE ?? "http://localhost:3000";
const url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/gfgkiit";
if (![base, url].every((u) => ["localhost", "127.0.0.1"].includes(new URL(u).hostname))) throw new Error("only for a copy on this computer");
const sql = postgres(url, { max: 2, onnotice: () => {} });
// Letters only: the site refuses a name with a digit in it, because that is how roll numbers slip in.
const tag = String(Date.now()).slice(-9).replace(/\d/g, (d) => "abcdefghij"[d]), slug = `zz-flow-${tag}`, title = `ZZ flow ${tag}`, person = `ZZ Flow ${tag}`, mail = `zz-flow-${tag}@kiit.ac.in`;
const since = new Date();
let bad = 0;
const say = (ok, name, more = "") => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${name} ${ok ? "" : more}`); };
const b = await chromium.launch({ channel: "chromium", args: ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const errors = [];
async function as(email) {
  const c = await b.newContext({ baseURL: base, viewport: { width: 1280, height: 900 } });
  await c.addInitScript(() => { try { sessionStorage.setItem("gfg:loaded", "1"); } catch {} });
  const p = await c.newPage();
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  if (email) {
    await p.goto("/sign-in"); await quiet(p);
    await p.fill("input[name=email]", email);
    await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/sign-in")), p.press("input[name=email]", "Enter")]);
  }
  return p;
}
// Links loaded ahead can stay "open" for the test browser long after they're answered, so quiet is waited for only briefly.
const quiet = (p) => p.waitForLoadState("networkidle", { timeout: 2000 }).catch(() => {});
const go = async (p, path) => { await p.goto(path); await quiet(p); };
const html = (path) => fetch(base + path).then(async (r) => ({ status: r.status, text: await r.text() }));
const until = async (test) => { for (let i = 0; i < 40; i++) { if (await test()) return true; await new Promise((r) => setTimeout(r, 250)); } return false; };
const place = async (email) => (await sql`select r.status, r.code, r.checked_in_at from rsvps r join events e on e.id = r.event_id where e.slug = ${slug} and lower(r.email) = ${email}`)[0];
const step = async (name, work) => { try { await work(); } catch (e) { say(false, name, e.message.split("\n").slice(0, 3).join(" ").slice(0, 300)); } };
const ist = (hours) => new Date(Date.now() + hours * 36e5 + 330 * 6e4).toISOString().slice(0, 16);

/** Whoever looks after web already on this copy. Set aside for the test and put back after it. */
const had = await sql`delete from domain_admins a using people p where p.id = a.person_id and (a.domain = 'web' or p.name = 'Test member administration') returning a.domain, a.person_id, a.assigned_by, a.created_at`;
try {
  const fresh = await as(mail), lead = await as("test-lead-web@kiit.ac.in"), second = await as("test-member-web@kiit.ac.in"), core = await as("test-core-marketing@kiit.ac.in"), boss = await as("test-president-web@kiit.ac.in");
  const other = await as("test-lead-ai-ml@kiit.ac.in"), adminLead = await as("test-lead-administration@kiit.ac.in"), admin = await as("test-member-administration@kiit.ac.in"), vice = await as("test-vice-marketing@kiit.ac.in");
  await Promise.all([lead, second, core, boss, other, adminLead, admin, vice].map((p) => p.goto("about:blank")));

  const status = async () => (await sql`select p.status, p.access from people p join people_private v on v.person_id = p.id where v.email = ${mail}`)[0];
  const words = (p) => p.locator("main").innerText();
  await step("an account", async () => {
    say(new URL(fresh.url()).pathname === "/welcome", "a new address lands on the welcome page", fresh.url());
    await fresh.fill("input[name=name]", person);
    await fresh.selectOption("select[name=year]", { index: 1 });
    await fresh.getByRole("button", { name: "Pour my pass" }).click();
    say(await until(async () => (await status())?.status === "student"), "they have an account and nothing more");
    await go(fresh, "/dashboard");
    say(new URL(fresh.url()).pathname === "/me", "the dashboard sends them back to their pass", fresh.url());
    for (const room of ["/dashboard/people", "/dashboard/tasks", "/dashboard/meetings"]) { await go(fresh, room); say(!new URL(fresh.url()).pathname.startsWith("/dashboard"), `${room} is shut`, fresh.url()); }
    await go(fresh, "/join");
    say((await words(fresh)).includes("Applications are closed right now") && !(await fresh.locator("textarea").count()), "they can't apply while applications are closed", (await words(fresh)).slice(0, 300));
    await go(core, "/dashboard/people?show=accounts");
    say((await words(core)).includes("isn't open to you") && !(await words(core)).includes(person), "the core team doesn't see who has an account");
  });
  await step("applying", async () => {
    await go(boss, "/dashboard/people?show=accounts");
    await boss.locator("tr, li").filter({ hasText: person }).getByRole("button", { name: /^Let them apply/ }).first().click();
    say(await until(async () => (await sql`select 1 from people where name = ${person} and may_apply`).length), "the president lets one person apply");
    await go(fresh, "/join");
    await fresh.locator("input[name=domain][value=web]").check({ force: true });
    await fresh.fill("textarea[name=a-why]", `Because ${tag}`);
    await fresh.getByRole("button", { name: "Send my application" }).click();
    say(await until(async () => (await status()).status === "waiting"), "their application is in", (await words(fresh)).slice(0, 300));
    say(await until(async () => (await words(fresh)).includes("We have your application")), "and the page says so");
    await go(fresh, "/dashboard");
    say(new URL(fresh.url()).pathname === "/me", "applying opens nothing");
    say(!(await html("/members")).text.includes(person), "nobody sees them on the wall");
  });
  await step("approving", async () => {
    await go(core, "/dashboard/people");
    say(!(await words(core)).includes(`Because ${tag}`), "the core team can't read it", (await words(core)).slice(0, 300));
    await go(adminLead, "/dashboard/people");
    say(!(await words(adminLead)).includes(person), "nor can the Administration lead, who answers for Administration only");
    await go(other, "/dashboard/people");
    say(!(await words(other)).includes(person), "another domain's lead doesn't see it");
    await go(vice, "/dashboard/people");
    say((await vice.getByRole("button", { name: /^Approve/ }).count()) > 0, "the vice president could approve it");
    await go(lead, "/dashboard/people");
    const row = lead.getByRole("listitem").filter({ hasText: person }).first();
    await row.getByRole("button", { name: /^Approve/ }).click();
    say(await until(async () => { const s = await status(); return s.status === "approved" && s.access === "member"; }), "the lead of their domain approves them");
    await row.getByRole("button", { name: /^Undo/ }).click();
    say(await until(async () => (await status()).status === "waiting"), "and can take that back");
    await go(lead, "/dashboard/people");
    await lead.getByRole("listitem").filter({ hasText: person }).first().getByRole("button", { name: /^Approve/ }).click();
    say(await until(async () => (await status()).status === "approved"), "and approve again");
    say(await until(async () => (await html("/members")).text.includes(person)), "the members wall shows them");
    say(!(await html("/members")).text.includes(mail), "and not their address");
    await go(fresh, "/dashboard");
    say(new URL(fresh.url()).pathname === "/dashboard" && (await fresh.locator("body").innerText()).includes("Tasks"), "the member dashboard opens", fresh.url());
  });
  await step("administration", async () => {
    await go(admin, "/dashboard/domains");
    say((await words(admin)).includes("No domain to look after yet"), "an admin with no domain is told so", (await words(admin)).slice(0, 200));
    await go(lead, "/dashboard/domains/web");
    say(!(await lead.getByRole("button", { name: /^(Assign|Take off)/ }).count()), "a domain lead can't assign admins");
    await go(adminLead, "/dashboard/domains/web");
    await adminLead.selectOption("select[name=person]", { label: "Test member administration" });
    await adminLead.getByRole("button", { name: "Assign them" }).click();
    say(await until(async () => (await sql`select 1 from domain_admins a join people p on p.id = a.person_id where a.domain = 'web' and p.name = 'Test member administration'`).length), "the admin lead assigns an admin to web");
    await go(admin, "/dashboard/domains/web");
    say((await words(admin)).includes("Who looks after it") && !(await admin.locator("nav").first().innerText()).includes("Money"), "the admin opens web's page, and gets no other rooms", (await words(admin)).slice(0, 200));
    for (const room of ["/dashboard/domains/ai-ml", "/dashboard/people", "/dashboard/events", "/dashboard/messages"]) { await go(admin, room); say((await words(admin)).includes("isn't open to you"), `${room} is shut for that admin`, (await words(admin)).slice(0, 120)); }
    await go(vice, "/dashboard/history"); say((await words(vice)).includes("history") && !(await words(vice)).includes("isn't open to you"), "the vice president reads the history");
    await go(vice, "/dashboard/handover"); say((await words(vice)).includes("isn't open to you"), "but can't hand over the year");
  });
  await step("a meeting and its minutes", async () => {
    await go(lead, "/dashboard/meetings/new");
    await lead.fill("input[name=title]", title);
    await lead.locator("input[type=datetime-local]").fill(ist(30));
    say(!(await lead.locator("input[name=link]").isVisible()) && (await lead.locator("input[name=place]").isVisible()), "in person asks for a room and no link");
    await lead.locator("input[name=mode][value=online]").check({ force: true });
    say((await lead.locator("input[name=link]").isVisible()) && !(await lead.locator("input[name=place]").isVisible()), "online asks for a link and no room");
    await lead.fill("input[name=link]", "meet.google.com/abc-defg-hij");
    await lead.fill("textarea[name=agenda]", "1. First point\n2. Second point");
    await lead.getByRole("button", { name: "Set up the meeting" }).click();
    const meeting = async () => (await sql`select id, mode, link, long from meetings where title = ${title}`)[0];
    say(await until(async () => (await meeting())?.link === "https://meet.google.com/abc-defg-hij"), "a lead sets up an online meeting", (await words(lead)).slice(0, 300));
    const { id } = await meeting(), at = `/dashboard/meetings/${id}`;
    await go(second, "/dashboard/meetings"); say((await words(second)).includes(title), "members of the domain see it coming");
    await go(second, at); say((await words(second)).includes("Second point") && !(await second.locator("textarea").count()), "with its agenda, and nothing to change");
    await go(other, "/dashboard/meetings"); say(!(await words(other)).includes(title), "another domain doesn't");
    await sql`update meetings set starts_at = now() - interval '5 hours' where id = ${id}`;
    await go(admin, "/dashboard/meetings?show=write"); say((await words(admin)).includes(title), "once it's over, the admin has minutes to write");
    await go(admin, at);
    const pick = (name, buffer) => admin.locator("input[name=file]").setInputFiles({ name, mimeType: "application/octet-stream", buffer });
    const files = async () => (await sql`select file_name, file_size, file_path from minutes where meeting_id = ${id}`)[0];
    for (const [name, buffer, why] of [["big.pdf", Buffer.alloc(3e6, "%PDF-"), "The most is 2 MB"], ["big.txt", Buffer.alloc(3e5, "a"), "The most is 200 KB"], ["photo.png", Buffer.from("x"), "Use a PDF"], ["old.doc", Buffer.from("x"), "old Word format"]]) {
      await pick(name, buffer);
      say((await words(admin)).includes(why) && !(await admin.locator("input[name=file]").evaluate((e) => e.files.length)), `${name} is refused before it's sent`);
    }
    await pick("fake.pdf", Buffer.from("not a pdf"));
    await admin.getByRole("button", { name: "Save a draft" }).click();
    say(await until(async () => (await words(admin)).includes("isn't really a PDF")) && !(await files()), "a file that only calls itself a PDF is refused by the server");
    await pick("fake.docx", Buffer.from("PK\u0003\u0004 nothing"));
    await admin.getByRole("button", { name: "Save a draft" }).click();
    say(await until(async () => (await words(admin)).includes("isn't really a Word file")), "and so is a made-up Word file");
    await pick("../../MOM <web>.txt", Buffer.from(`Minutes of ${tag}, नमस्ते`));
    await admin.fill("textarea[name=discussed]", `Talked ${tag}`); await admin.fill("textarea[name=next]", `Print the ${tag} posters`);
    await admin.getByRole("button", { name: "Save a draft" }).click();
    say(await until(async () => (await sql`select 1 from minutes where meeting_id = ${id} and published_at is null`).length), "a draft is saved", (await words(admin)).slice(0, 400));
    const kept = await files();
    say(kept?.file_name === "MOM web.txt" && kept.file_size > 10, "with its text file, under a safe name", JSON.stringify(kept));
    const fetchFile = (p) => p.evaluate(async (path) => { const r = await fetch(path); return { status: r.status, type: r.headers.get("content-type"), as: r.headers.get("content-disposition"), text: (await r.text()).slice(0, 200) }; }, `${at}/file`);
    await go(second, at); say(!(await words(second)).includes(`Talked ${tag}`), "which members can't read");
    say((await fetchFile(second)).status === 404, "nor download its file");
    await go(admin, at); await admin.getByRole("button", { name: "Add to the history" }).click();
    say(await until(async () => (await sql`select 1 from minutes where meeting_id = ${id} and published_at is not null`).length), "the admin adds it to the history", (await words(admin)).slice(0, 400));
    await go(second, "/dashboard/meetings?show=past"); say((await words(second)).includes(title) && (await words(second)).includes("Ready to read"), "it shows up in the history");
    await go(second, at); say((await words(second)).includes(`Talked ${tag}`) && (await words(second)).includes("Written by Test member administration"), "whoever missed it reads what happened");
    const got = await fetchFile(second); say(got.status === 200 && got.text.includes(`Minutes of ${tag}`) && got.as.startsWith("attachment"), "and downloads the file", JSON.stringify(got));
    await go(other, "/dashboard"); say((await fetchFile(other)).status === 404, "another domain's lead can't");
    await go(admin, at); await pick("final.pdf", Buffer.from("%PDF-1.4 final")); await admin.getByRole("button", { name: "Save the changes" }).click();
    say(await until(async () => (await files()).file_name === "final.pdf"), "a new file takes the old one's place", (await words(admin)).slice(0, 300));
    const { access } = await import("node:fs/promises"), onDisk = (path) => access(`.local-files/minutes/${path}`).then(() => true, () => false);
    say(await until(async () => !(await onDisk(kept.file_path))) && (await onDisk((await files()).file_path)), "and the old one is deleted");
    const last = (await files()).file_path;
    await go(admin, at); await admin.locator("input[name=drop]").check(); await admin.getByRole("button", { name: "Save the changes" }).click();
    say(await until(async () => (await files()).file_path === null) && (await until(async () => !(await onDisk(last)))), "and taking it away deletes it too");
    await go(second, "/dashboard"); say((await words(second)).includes("What you missed"), "and the overview points there");
    await go(admin, at);
    await admin.getByRole("button", { name: /^Make a task/ }).click();
    await admin.locator("dialog[open]").getByRole("button", { name: "Add the task" }).click();
    say(await until(async () => (await sql`select 1 from tasks where title = ${`Print the ${tag} posters`} and domain = 'web'`).length), "a next step becomes a task for web");
  });
  await step("publishing", async () => {
    await go(lead, "/dashboard/events/new");
    await lead.fill("input[name=title]", title);
    await lead.selectOption("select[name=kind]", "talk");
    const times = lead.locator("input[type=datetime-local]");
    await times.nth(0).fill(ist(2)); await times.nth(1).fill(ist(4));
    await lead.fill("[name=venue]", "Test hall");
    await lead.fill("[name=summary]", "Made by scripts/check-flows.mjs, and removed by it.");
    await lead.fill("input[name=seats]", "1");
    const link = lead.locator("input[name=slug]");
    if (!(await link.isVisible())) await lead.locator("details", { has: link }).locator("summary").first().click();
    await link.fill(slug);
    await lead.getByRole("button", { name: "Save and go live" }).click();
    say(await until(async () => (await sql`select 1 from events where slug = ${slug} and state = 'published' and seats = 1`).length), "a lead publishes an event with one seat", (await lead.locator("main").innerText()).slice(0, 300));
    say(await until(async () => (await html("/events")).text.includes(title)), "it's on the public events page");
  });
  const book = async (p) => {
    await go(p, `/events/${slug}`);
    await p.locator("form input[name=branch]").fill("CSE");
    const year = p.locator("form select[name=year]");
    if (await year.count()) await year.selectOption({ index: 1 });
    await p.waitForTimeout(1600); // the speed trap for bots
    await p.locator("#rsvp button[type=submit]").first().click();
  };
  await step("booking", async () => {
    const outsider = await as();
    await go(outsider, `/events/${slug}`);
    say(!(await outsider.locator("#rsvp input").count()) && (await outsider.getByRole("link", { name: "Sign in to RSVP" }).count()) > 0, "nobody can RSVP without signing in", (await outsider.locator("#rsvp").innerText()).slice(0, 200));
    await go(outsider, "/sign-in");
    await outsider.fill("input[name=email]", "zz@gmail.com");
    await outsider.press("input[name=email]", "Enter");
    await outsider.waitForURL(/problem=not_kiit/);
    say(await until(async () => (await outsider.locator("main").innerText()).includes("isn’t a KIIT address")), "and a Gmail address can't sign in");
    await outsider.context().close();
    await book(fresh);
    say(await until(async () => (await place(mail))?.status === "going"), "the new member gets the last seat", (await fresh.locator("#rsvp").innerText()).slice(0, 200));
    await book(second);
    say(await until(async () => (await place("test-member-web@kiit.ac.in"))?.status === "waitlist"), "the next person is waitlisted");
    const mine = await place(mail);
    const stranger = await as();
    await go(stranger, `/pass/${mine.code}`);
    say(!(await stranger.locator("main form").count()), "a stranger with the link can't change it");
    await stranger.context().close();
    await go(fresh, `/pass/${mine.code}`);
    say(await fresh.locator("svg").first().isVisible(), "the pass opens with its QR code");
    say(!(await fresh.locator("main form, main details").count()), "and nothing on it gives the seat back");
    // The event's team can still free a seat.
    const [{ id }] = await sql`select id from events where slug = ${slug}`;
    await go(lead, `/dashboard/events/${id}?q=${encodeURIComponent(person)}`);
    await lead.locator("details summary", { hasText: "More" }).first().click();
    await lead.getByRole("button", { name: /^Cancel RSVP/ }).click();
    await lead.getByRole("button", { name: "Cancel their RSVP" }).click();
    say(await until(async () => (await place("test-member-web@kiit.ac.in")).status === "going"), "the team frees a seat, and the waitlist moves up");
  });
  await step("the door", async () => {
    const { code } = await place("test-member-web@kiit.ac.in");
    const [{ id }] = await sql`select id from events where slug = ${slug}`;
    await go(lead, `/dashboard/scan?event=${id}`);
    const scan = (p) => p.evaluate(async (ask) => { const r = await fetch("/dashboard/scan/door", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ask) }); return r.ok ? (await r.json()).result : r.status; }, { do: "scan", event: id, code });
    say((await scan(second)) === 403, "a member can't scan");
    const first = await scan(lead);
    say(first === "ok", "the lead scans the pass in", String(first));
    say((await scan(lead)) === "already", "a second scan says already in");
  });
  await step("certificates", async () => {
    await sql`update events set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 minute' where slug = ${slug}`;
    await go(lead, `/dashboard/certificates/${slug}`);
    await lead.getByRole("button", { name: /^Issue/ }).click();
    let made;
    say(await until(async () => (made = (await sql`select c.code, c.name from certificates c join events e on e.id = c.event_id where e.slug = ${slug}`)[0])), "whoever was scanned gets a certificate", (await lead.locator("main").innerText()).slice(0, 300));
    const page = await html(`/certificates/${made.code}`);
    say(page.status === 200 && page.text.includes(made.name) && page.text.includes(title), "anyone can check it");
    const fake = await html("/certificates/ABCDEF0123456789");
    say(page.text.includes("data-certificate") && !fake.text.includes("data-certificate") && fake.text.includes("noindex"), "a made-up code isn't confirmed", `${fake.status}`);
  });
  await step("photos", async () => {
    const [{ id }] = await sql`select id from events where slug = ${slug}`;
    await go(lead, `/dashboard/photos/${id}`);
    const picture = await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#2e8e46" } }).jpeg().toBuffer();
    await lead.locator("input[type=file]").first().setInputFiles({ name: "one.jpg", mimeType: "image/jpeg", buffer: picture });
    const one = async () => (await sql`select p.src from photos p join albums a on a.id = p.album_id join events e on e.id = a.event_id where e.slug = ${slug}`)[0];
    say(await until(one), "a photo uploads into the event's album", (await lead.locator("main").innerText()).slice(0, 200));
    const { src } = await one();
    say(await until(async () => (await html(`/memories/${slug}`)).text.includes(src.split("/").pop())), "and shows in the public album");
  });
  await step("a message", async () => {
    const guest = await as();
    await go(guest, "/contact");
    await guest.locator("input[name=about][value=other]").check({ force: true });
    await guest.fill("input[name=name]", person);
    await guest.fill("input[name=email]", "zz@example.com");
    await guest.fill("textarea[name=message]", `Hello from ${tag}`);
    await guest.waitForTimeout(1600);
    await guest.locator("main form button[type=submit]").click();
    say(await until(async () => (await sql`select 1 from messages where name = ${person}`).length), "the contact form saves", (await guest.locator("main").innerText()).slice(0, 200));
    await go(core, "/dashboard/messages");
    say((await core.locator("main").innerText()).includes(person), "the core team sees it");
    await go(lead, "/dashboard/messages");
    say(!(await lead.locator("body").innerText()).includes(person), "a lead doesn't");
  });
  await step("leaving", async () => {
    await go(fresh, "/me");
    await fresh.getByRole("button", { name: /delete (my|your) account/i }).first().click();
    const box = fresh.locator("dialog[open]");
    await box.waitFor();
    for (const f of await box.locator("input[type=checkbox]").all()) await f.check();
    await box.getByRole("button", { name: /delete/i }).last().click();
    say(await until(async () => !(await sql`select 1 from people_private where email = ${mail}`).length), "an account can delete itself", (await box.innerText().catch(() => "")).slice(0, 200));
    say(await until(async () => !(await html("/members")).text.includes(person)), "and leaves the members wall");
    say((await sql`select 1 from rsvps where email = ${mail}`).length === 0, "and no address stays behind");
  });
  say(!errors.length, "no script errors on any page", [...new Set(errors)].join(" | "));
} finally {
  await b.close();
  const { rm } = await import("node:fs/promises");
  for (const { src } of await sql`select p.src from photos p join albums a on a.id = p.album_id where a.slug = ${slug}`) if (src.startsWith("/local-files/photos/")) await rm(`.local-files/${src.slice(13)}`, { force: true });
  await sql`delete from tasks where title like ${`%${tag}%`}`;
  for (const { id } of await sql`delete from meetings where title = ${title} returning id`) await (await import("node:fs/promises")).rm(`.local-files/minutes/${id}`, { recursive: true, force: true });
  await sql`delete from domain_admins a using people p where p.id = a.person_id and a.domain = 'web' and p.name = 'Test member administration'`;
  if (had.length) await sql`insert into domain_admins ${sql(had)} on conflict do nothing`;
  await sql`delete from certificates where event_id in (select id from events where slug = ${slug})`;
  await sql`delete from mail_queue where payload::text like ${`%${tag}%`}`;
  await sql`delete from events where slug = ${slug}`;
  await sql`delete from messages where name = ${person}`;
  await sql`delete from people where name = ${person}`;
  await sql`delete from auth.users where email = ${mail}`;
  await sql`delete from history_log where at >= ${since} and (label is null or label ilike 'zz flow%' or label ilike ${`%${tag}%`})`;
  await sql.end();
}
console.log(bad ? `${bad} FAILED` : "every flow works");
process.exitCode = bad ? 1 : 0;
