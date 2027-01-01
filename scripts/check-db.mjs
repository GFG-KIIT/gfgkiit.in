// Proves the database rules. Makes two throwaway databases on the local server, tries to break in as every kind of person, and drops them.
//   node scripts/check-db.mjs            prints what fails and a count for each part
//   node scripts/check-db.mjs -v         prints every check
// The second database copies how Supabase is set up: the owner is not a superuser, and anon and authenticated get everything by default.
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const url = new URL(process.env.CHECK_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/postgres");
if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("check-db only runs on a local server");
const verbose = process.argv.includes("-v");
const tag = `gfgkiit_check_${randomBytes(4).toString("hex")}`, plain = `${tag}_plain`, supa = `${tag}_supa`, owner = `${tag}_owner`, rest = `${tag}_rest`, password = randomBytes(16).toString("hex");
const connect = (database, max = 1, user = url.username, pass = url.password) => postgres({ host: url.hostname, port: Number(url.port || 5432), database, user, password: pass, max, prepare: false, onnotice: () => {} });

let passed = 0, failed = 0, part = "", partCount = 0;
const section = (name) => { if (part) console.log(`ok   ${part}: ${partCount} checks`); part = name; partCount = 0; };
function check(what, good, detail = "") {
  if (good) { passed++; partCount++; if (verbose) console.log("ok  ", what, detail); }
  else { failed++; console.log("FAIL", `${part}: ${what}`, detail); }
}
const same = (what, got, want) => check(what, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const admin = connect("postgres");
let sys, web, god;
try {
  // Set up ---------------------------------------------------------------------------------------------------------
  section("migrations apply");
  await admin.unsafe(`create database ${plain}`);
  const plainUrl = new URL(url); plainUrl.pathname = plain;
  const run = () => spawnSync("node", ["scripts/db.mjs", "migrate"], { env: { ...process.env, DATABASE_URL: plainUrl.href }, encoding: "utf8" });
  const first = run(), second = run();
  check("on plain Postgres", first.status === 0 && first.stdout.includes("applied"), first.stderr);
  check("a second run does nothing", second.status === 0 && second.stdout.trim() === "", second.stdout + second.stderr);

  await admin.unsafe(`create role ${owner} login password '${password}' nosuperuser bypassrls createrole`);
  await admin.unsafe(`create role ${rest} login password '${password}' nosuperuser noinherit`);
  await admin.unsafe(`grant anon, authenticated, service_role to ${owner}, ${rest}`);
  await admin.unsafe(`create database ${supa} owner ${owner}`);
  god = connect(supa);
  await god.unsafe(await readFile("supabase/local/auth-stub.sql", "utf8"));
  await god.unsafe(`grant usage on schema auth to ${owner}; grant all on auth.users to ${owner}; grant usage on schema public to anon, authenticated, service_role;
    alter default privileges for role ${owner} in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges for role ${owner} in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges for role ${owner} in schema public grant all on sequences to anon, authenticated, service_role`);
  sys = connect(supa, 4, owner, password);
  web = connect(supa, 30, rest, password);
  await sys`create schema app`;
  await sys`create table app.migrations (name text primary key, at timestamptz not null default now())`;
  for (const name of (await readdir("supabase/migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    const text = await readFile(`supabase/migrations/${name}`, "utf8");
    const problem = await sys.begin((tx) => tx.unsafe(text)).then(() => null, (e) => e);
    check(`${name} as Supabase would run it`, !problem, problem?.message);
    if (problem) throw problem;
  }

  // Everyone ---------------------------------------------------------------------------------------------------------
  /* name: [access, status, domain]. "nobody" has an account but no row in people. */
  const cast = {
    fresh: ["guest", "new", null], guest: ["guest", "student", null], waiting: ["guest", "waiting", "web"], declined: ["guest", "declined", "web"], alumni: ["guest", "alumni", "web"],
    member: ["member", "approved", "web"], member2: ["member", "approved", "ai-ml"], lead: ["lead", "approved", "web"], colead: ["lead", "approved", "web"], lead2: ["lead", "approved", "ai-ml"], sponsorLead: ["lead", "approved", "sponsorships"],
    core: ["core", "approved", "marketing"], core2: ["core", "approved", "marketing"], president: ["president", "approved", "web"], vice: ["vice_president", "approved", "marketing"],
    adminLead: ["lead", "approved", "administration"], admin: ["member", "approved", "administration"], admin2: ["member", "approved", "administration"],
  };
  const id = {}, user = { nobody: randomUUID() };
  await sys`insert into auth.users (id, email) values (${user.nobody}, 'nobody@kiit.ac.in')`;
  async function addPerson(name, access, status, domain) {
    id[name] = randomUUID(); user[name] = randomUUID();
    await sys`insert into auth.users (id, email) values (${user[name]}, ${`${name.toLowerCase()}@kiit.ac.in`})`;
    await sys`insert into people (id, name, access, status, domain) values (${id[name]}, ${name}, ${access}, ${status}, ${domain})`;
    await sys`insert into people_private (person_id, user_id, email, phone) values (${id[name]}, ${user[name]}, ${`${name.toLowerCase()}@kiit.ac.in`}, '1')`;
  }
  for (const [name, [access, status, domain]] of Object.entries(cast)) await addPerson(name, access, status, domain);
  const everyone = ["anon", "nobody", ...Object.keys(cast)];
  const tops = ["vice", "president"], cores = ["core", "core2", ...tops], leads = ["lead", "colead", "lead2", "sponsorLead", "adminLead", ...cores], members = ["member", "member2", "admin", "admin2", ...leads], webTeam = ["lead", "colead", ...cores];
  /* Who answers for web's people: its leads and the top two. The core team runs web's events, and nothing else of web's. */
  const webLeads = ["lead", "colead", ...tops];
  /* Runs web's tasks and meetings: its leads, the admin assigned to it and the admin lead. */
  const webCare = ["admin", "adminLead", ...webLeads];

  class Undo extends Error {}
  /** One request as this person, the way Supabase's REST service makes it. Undone afterwards unless `keep`. */
  async function as(who, work, keep = false) {
    let result;
    try {
      await web.begin(async (tx) => {
        const role = who === "anon" ? "anon" : "authenticated";
        await tx`select set_config('request.jwt.claims', ${JSON.stringify(who === "anon" ? { role } : { sub: user[who], role })}, true)`;
        await tx.unsafe(`set local role ${role}`);
        const rows = await work(tx);
        result = { ok: true, n: rows.count, rows: [...rows] };
        if (!keep) throw new Undo();
      });
    } catch (e) { if (!(e instanceof Undo)) result = { ok: false, n: 0, rows: [], error: e.message, code: e.code }; }
    return result;
  }
  const refused = async (what, who, work, error) => { const r = await as(who, work); check(`${who} can't ${what}`, r.n === 0 && (!error || r.error === error), JSON.stringify(r)); };
  const allowed = async (what, who, work) => { const r = await as(who, work); check(`${who} can ${what}`, r.ok && r.n > 0, JSON.stringify(r)); return r.rows[0]; };
  /** Who gets through, out of everyone. */
  async function only(what, list, work) {
    const got = [], why = new Set();
    for (const who of everyone) { const r = await as(who, (tx) => work(tx, who)); if (r.ok && r.n > 0) got.push(who); else why.add(r.error ?? "no rows"); }
    same(what, got, everyone.filter((w) => list.includes(w)));
    if (verbose && !list.length) console.log("      ", [...why].join(" | "));
  }

  // Rows to fight over -----------------------------------------------------------------------------------------------
  const soon = new Date(Date.now() + 864e5), later = new Date(Date.now() + 9e7), past = new Date(Date.now() - 9e7), ended = new Date(Date.now() - 864e5);
  const make = async (table, row) => (await sys`insert into ${sys(table)} ${sys(row)} returning *`)[0];
  const event = (slug, domain, more = {}) => make("events", { slug, title: slug, kind: "talk", domain, starts_at: soon, ends_at: later, summary: "x", state: "published", ...more });
  const ev = await event("web-talk", "web", { sheet_id: "s".repeat(30), created_by: id.lead }), evAi = await event("ai-talk", "ai-ml"), draft = await event("web-draft", "web", { state: "draft" }), old = await event("old-talk", "web", { starts_at: past, ends_at: ended }), evNone = await event("chapter-talk", null);
  const rs = await make("rsvps", { event_id: ev.id, person_id: id.guest, name: "guest", email: "guest@kiit.ac.in", status: "going" });
  const rsAi = await make("rsvps", { event_id: evAi.id, person_id: id.member, name: "member", email: "member@kiit.ac.in", status: "going" });
  const rsLoose = await make("rsvps", { event_id: ev.id, name: "belongs to nobody", email: "o@example.com", status: "going" });
  await make("rsvps", { event_id: old.id, person_id: id.member, name: "member", email: "member@kiit.ac.in", status: "going", checked_in_at: past });
  const al = await make("albums", { slug: "web-album", title: "web", event_id: ev.id }), alHidden = await make("albums", { slug: "hidden-album", title: "h", published: false }), alAi = await make("albums", { slug: "ai-album", title: "ai", event_id: evAi.id });
  const pic = (album, more = {}) => ({ album_id: album.id, src: "/memories/x.webp", width: 1, height: 1, ...more });
  const ph = await make("photos", pic(al, { added_by: id.lead })); await make("photos", pic(al, { hidden: true })); await make("photos", pic(alHidden));
  for (const who of ["waiting", "declined"]) await make("member_requests", { person_id: id[who], why: "x" });
  const msg = await make("messages", { topic: "x", name: "x", email: "x@example.com", body: "x" });
  const alum = (more) => ({ name: "a", batch: 2024, then_role: "x", now_role: "x", achievement: "x", person_id: id.alumni, ...more });
  await make("alumni", alum({ consent: true, published: true })); await make("alumni", alum({}));
  await make("companies", { name: "c", logo: "/companies/c.svg" }); await make("site_blocks", { key: "goals", value: sys.json([]) });
  await sys`select app.queue_mail('x@example.com', 'x', '{}', 'k')`; await sys`select app.rate_ok('k', 1, 60)`;
  const drive = (slug, state, more = {}) => make("drives", { slug, title: slug, opens_at: past, closes_at: soon, domains: ["web", "ai-ml", "sponsorships"], state, questions: sys.json([{ id: "why", max: 20, required: true }]), ...more });
  const dr = await drive("open-drive", "open"), drDraft = await drive("draft-drive", "draft"), drDone = await drive("done-drive", "released");
  const slot = await make("slots", { drive_id: dr.id, domain: "web", starts_at: soon, place: "x" }), slotAi = await make("slots", { drive_id: dr.id, domain: "ai-ml", starts_at: soon, place: "x" });
  const apply = (d, person, domain, stage = "applied") => make("applications", { drive_id: d.id, person_id: id[person], domain, stage, answers: sys.json({ why: "x" }) });
  const ap = await apply(dr, "waiting", "web", "interview"), apLead = await apply(dr, "lead", "web"), apAi = await apply(dr, "member", "ai-ml"), apDone = await apply(drDone, "guest", "web");
  for (const a of [ap, apLead, apDone]) { await make("reviews", { application_id: a.id, decision: "no", decided_by: id.core }); await make("scores", { application_id: a.id, by_person: id.colead, score: 2 }); }
  const cert = await make("certificates", { event_id: old.id, person_id: id.member, name: "member", kind: "won" });
  const sp = await make("sponsors", { name: "s" }); await make("sponsor_promises", { sponsor_id: sp.id, what: "x" });
  const task = (title, domain, more = {}) => make("tasks", { title, domain, ...more });
  const tk = await task("web", "web", { owner_id: id.member, created_by: id.lead }), tkAi = await task("ai", "ai-ml", { owner_id: id.member }), tkAll = await task("all", null), tkGuest = await task("given to a guest", "ai-ml", { owner_id: id.guest }), tkEx = await task("made before stepping down", "web", { created_by: id.member2, owner_id: id.member2 });
  const mt = await make("meetings", { title: "web", domain: "web", starts_at: soon, created_by: id.lead }); const mtAll = await make("meetings", { title: "all", domain: null, starts_at: soon });
  await make("domain_admins", { domain: "web", person_id: id.admin });
  const mtPast = await make("meetings", { title: "web, over", domain: "web", starts_at: past, mode: "online", link: "https://meet.example/x" }), mtDraft = await make("meetings", { title: "web, draft minutes", domain: "web", starts_at: past });
  await make("minutes", { meeting_id: mtPast.id, discussed: "x", published_at: ended }); await make("minutes", { meeting_id: mtDraft.id, discussed: "secret for now" });
  await make("meeting_people", { meeting_id: mt.id, person_id: id.member });
  await make("budgets", { event_id: ev.id, planned_paise: 1 });
  const billRow = (e, more = {}) => ({ event_id: e?.id ?? null, title: "b", amount_paise: 1, spent_on: "2026-01-01", ...more });
  const bill = await make("bills", billRow(ev, { file_path: "web/one.webp", added_by: id.lead })); await make("bills", billRow(evAi, { file_path: "ai/two.webp" })); await make("bills", billRow(null));
  const term = await make("terms", { name: "2025-26" }); await make("term_people", { term_id: term.id, person_id: id.member, name: "m", role_title: "x", access: "member" });

  // Shape ------------------------------------------------------------------------------------------------------------
  section("what is open at all");
  same("every table has row level security", (await sys`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`).map((r) => r.relname), []);
  same("no views or functions in the exposed schema", (await sys`select relname as n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm') union all select proname from pg_proc where pronamespace = 'public'::regnamespace`).map((r) => r.n), []);
  same("no function borrows a caller's search path", (await sys`select proname from pg_proc where pronamespace = 'app'::regnamespace and not ('search_path=""' = any (coalesce(proconfig, '{}')))`).map((r) => r.proname), []);
  const may = async (role) => (await sys`select proname from pg_proc p where pronamespace = 'app'::regnamespace and has_function_privilege(${role}, p.oid, 'execute') order by 1`).map((r) => r.proname);
  const helpers = ["at_least", "is_system", "leads", "me", "my_access", "my_domain", "runs_album", "runs_event", "seats_left", "verify_certificate"];
  const doing = ["apply", "ask_to_join", "book", "cancel_rsvp", "check_in", "delete_certificate", "domain_health", "event_sheet", "forget_rsvp", "hand_over", "heads_admins", "hosts", "in_domain", "invite_to_interview", "issue_attendance", "lead_of", "may_apply", "my_applicants", "my_events", "my_result", "my_reviews", "oversees", "own_undecided", "release_results", "reviews_application", "room_taken", "slot_room", "stop_asking", "take_slot", "tends", "undo_check_in", "withdraw", "writes_minutes"];
  same("functions strangers may call", await may("anon"), helpers);
  same("functions signed-in people may call", await may("authenticated"), [...helpers, ...doing].sort());
  same("tables in app are closed", (await sys`select relname from pg_class where relnamespace = 'app'::regnamespace and relkind = 'r' and (has_table_privilege('anon', oid, 'select') or has_table_privilege('authenticated', oid, 'select'))`).map((r) => r.relname), []);
  same("no sequences are open", (await sys`select relname from pg_class where relkind = 'S' and relnamespace = 'public'::regnamespace and (has_sequence_privilege('anon', oid, 'usage,select,update') or has_sequence_privilege('authenticated', oid, 'usage,select,update'))`).map((r) => r.relname), []);
  same("nobody can truncate or add triggers", (await sys`select relname from pg_class, unnest(array['anon', 'authenticated']) r where relkind = 'r' and relnamespace = 'public'::regnamespace and has_table_privilege(r, oid, 'truncate,trigger,references')`).map((r) => r.relname), []);
  same("strangers can write nothing", (await sys`select relname from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and (has_any_column_privilege('anon', oid, 'insert,update') or has_table_privilege('anon', oid, 'delete'))`).map((r) => r.relname), []);
  await sys.begin(async (tx) => {
    await tx`create table public.later (x integer)`;
    same("a table added later starts closed", (await tx`select has_table_privilege('anon', 'public.later', 'select') or has_table_privilege('authenticated', 'public.later', 'select,insert') as open`)[0].open, false);
    throw new Undo();
  }).catch((e) => { if (!(e instanceof Undo)) throw e; });
  const noRole = await web`select app.is_system()`.then(() => "ran", (e) => e.code);
  same("the REST login itself can't reach app", noRole, "42501");

  // Reading ----------------------------------------------------------------------------------------------------------
  section("who can read what");
  const sees = async (table, want, column = "id") => {
    for (const who of everyone) { const r = await as(who, (tx) => tx.unsafe(`select ${column} from public.${table}`)); same(`${who} reading ${table}`, r.ok ? r.n : "closed", want(who)); }
  };
  const inList = (list, yes, no = 0) => (who) => (who === "anon" ? "closed" : list.includes(who) ? yes : no);
  const approved = Object.values(cast).filter((c) => c[1] === "approved").length, all = Object.keys(cast).length, webHidden = Object.values(cast).filter((c) => c[1] !== "approved" && c[2] === "web").length;
  await sees("people", (who) => (tops.includes(who) ? all : ["lead", "colead"].includes(who) ? approved + webHidden + 1 /* applied to a web drive */ : approved + (cast[who] && cast[who][1] !== "approved" ? 1 : 0)));
  await sees("member_requests", (who) => (who === "anon" ? "closed" : tops.includes(who) || who === "lead" || who === "colead" ? 2 : who === "waiting" || who === "declined" ? 1 : 0), "why");
  await sees("membership", () => 1, "open_to_everyone");
  await sees("people_private", (who) => (who === "anon" ? "closed" : tops.includes(who) ? all : who === "nobody" ? 0 : 1), "email");
  await sees("events", (who) => (webTeam.includes(who) ? 5 : 4));
  await sees("rsvps", (who) => (who === "anon" ? "closed" : cores.includes(who) ? 4 : ["lead", "colead"].includes(who) ? 3 : who === "member" ? 2 : who === "guest" || who === "lead2" ? 1 : 0), "code");
  await sees("albums", (who) => (cores.includes(who) ? 3 : 2));
  await sees("photos", (who) => (cores.includes(who) ? 3 : ["lead", "colead"].includes(who) ? 2 : 1));
  await sees("messages", inList(cores, 1));
  await sees("alumni", (who) => (cores.includes(who) ? 2 : 1));
  await sees("companies", () => 1); await sees("site_blocks", () => 1, "key");
  await sees("mail_queue", () => "closed"); await sees("rate_hits", () => "closed", "key");
  const history = (await sys`select count(*)::int as n from history_log`)[0].n;
  await sees("history_log", inList(tops, history));
  await sees("drives", (who) => (tops.includes(who) ? 3 : 2));
  await sees("slots", (who) => (who === "anon" ? "closed" : tops.includes(who) ? 2 : ["lead", "colead", "lead2", "waiting"].includes(who) ? 1 : 0));
  await sees("applications", (who) => (who === "anon" ? "closed" : tops.includes(who) ? 4 : who === "lead" || who === "colead" ? 3 : ["lead2", "waiting", "member", "guest"].includes(who) ? 1 : 0));
  const judged = (who) => (who === "anon" ? "closed" : who === "colead" || tops.includes(who) ? 3 : who === "lead" ? 2 : 0);
  await sees("reviews", judged, "decision"); await sees("scores", judged, "score, note");
  await sees("certificates", inList(["member", ...webTeam], 1), "code");
  await sees("sponsors", inList(tops, 1)); await sees("sponsor_promises", inList(tops, 1));
  await sees("tasks", (who) => (who === "anon" ? "closed" : tops.includes(who) ? 5 : { core: 1, core2: 1, member: 4, member2: 4, lead: 3, colead: 3, lead2: 3, sponsorLead: 1, admin: 3, admin2: 1, adminLead: 5 }[who] ?? 0));
  await sees("meetings", (who) => (who === "anon" ? "closed" : !members.includes(who) ? 0 : webCare.includes(who) || cast[who][2] === "web" ? 4 : 1));
  await sees("minutes", (who) => (who === "anon" ? "closed" : webCare.includes(who) ? 2 : cast[who]?.[2] === "web" && members.includes(who) ? 1 : 0), "discussed");
  await sees("domain_admins", inList(members, 1), "domain");
  await sees("meeting_people", inList(["member", ...webCare], 1), "person_id");
  await sees("budgets", inList(tops, 1), "event_id");
  await sees("bills", inList(tops, 3));
  await sees("terms", inList(tops, 1)); await sees("term_people", inList(["president"], 1), "person_id");

  section("hidden columns");
  const hiddenFrom = async (role, table, open) => {
    const rows = await sys`select attname, has_column_privilege(${role}, attrelid, attnum, 'select') as open from pg_attribute where attrelid = ${`public.${table}`}::regclass and attnum > 0 and not attisdropped order by attname`;
    same(`${role} can't read these in ${table}`, rows.filter((r) => !r.open).map((r) => r.attname), open);
  };
  await hiddenFrom("anon", "people", ["access", "approved_at", "approved_by", "created_at", "decided_at", "decided_by", "may_apply"]);
  await hiddenFrom("anon", "alumni", ["consent", "person_id"]);
  await hiddenFrom("anon", "events", ["created_at", "created_by", "sheet_id"]);
  await hiddenFrom("authenticated", "events", ["sheet_id"]);
  for (const who of ["anon", "member", "lead", "president"]) {
    await refused("read sheet_id", who, (tx) => tx`select sheet_id from events`);
    await refused("filter by sheet_id", who, (tx) => tx`select id from events where sheet_id is not null`);
    await refused("get sheet_id back from an edit", who, (tx) => tx`update events set title = title where id = ${ev.id} returning sheet_id`);
  }
  await only("the sheet's id through its function", webTeam, (tx) => tx`select 1 from app.event_sheet(${ev.id}) s where s is not null`);

  // Writing ----------------------------------------------------------------------------------------------------------
  section("who can write what");
  const row = (table, value) => (tx) => tx`insert into ${tx(table)} ${tx(value)}`;
  const set = (table, value, where) => (tx) => tx`update ${tx(table)} set ${tx(value)} where ${Object.entries(where).map(([k, v], i) => tx`${i ? tx`and` : tx``} ${tx(k)} = ${v}`)}`;
  const del = (table) => (tx) => tx`delete from ${tx(table)}`;
  await only("add people", tops, row("people", { name: "new" }));
  await only("open applications to everyone", tops, (tx) => tx`update membership set open_to_everyone = true`);
  await only("write a request directly", [], (tx, who) => row("member_requests", { person_id: id[who] ?? id.guest, why: "x" })(tx));
  await only("change a request directly", [], (tx) => tx`update member_requests set why = 'y'`);
  await only("delete a request", [], del("member_requests"));
  await only("remove people", [], del("people"));
  await only("change an address", [], (tx) => tx`update people_private set email = 'evil@kiit.ac.in'`);
  await only("remove an address", [], del("people_private"));
  const evRow = (domain) => ({ slug: "new-one", title: "x", kind: "talk", domain, starts_at: soon, ends_at: later, summary: "x" });
  await only("add an event for web", webTeam, row("events", evRow("web")));
  await only("add an event for ai-ml", ["lead2", ...cores], row("events", evRow("ai-ml")));
  await only("add an event for Administration", [], row("events", evRow("administration")));
  await only("add an event for the whole chapter", cores, row("events", evRow(null)));
  await only("put a web event live", webTeam, set("events", { state: "published" }, { id: draft.id }));
  const evOurs = await event("chapter-draft", null, { state: "draft" });
  await only("put a whole-chapter event live", ["president"], set("events", { state: "published" }, { id: evOurs.id }));
  await only("hide a whole-chapter event", ["president"], set("events", { state: "draft" }, { id: evNone.id }));
  await only("add a whole-chapter event that is live at once", ["president"], row("events", { ...evRow(null), state: "published" }));
  await only("hand a hidden whole-chapter event to a domain", ["president"], set("events", { domain: "web" }, { id: evOurs.id }));
  await only("call off a whole-chapter event", cores, set("events", { state: "cancelled" }, { id: evNone.id }));
  await sys`delete from events where id = ${evOurs.id}`;
  await only("edit a web event", webTeam, set("events", { title: "y" }, { id: ev.id }));
  await only("edit a chapter event", cores, set("events", { title: "y" }, { id: evNone.id }));
  await only("delete a web draft", webTeam, (tx) => tx`delete from events where id = ${draft.id}`);
  await sys`insert into budgets (event_id, planned_paise) values (${draft.id}, 5)`;
  await only("delete a draft with a budget on it", [], (tx) => tx`delete from events where id = ${draft.id}`);
  await sys`delete from budgets where event_id = ${draft.id}`;
  same("a lead hears that another domain has the room, and members hear nothing", [(await as("lead", (tx) => tx`select app.room_taken(${dr.id}, ' X ', ${soon}, 15) as t`)).rows[0].t, (await as("member", (tx) => tx`select app.room_taken(${dr.id}, 'x', ${soon}, 15) as t`)).rows[0].t], [true, false]);
  await only("delete a published event", [], (tx) => tx`delete from events where state <> 'draft'`);
  await only("write to rsvps directly", [], set("rsvps", { status: "cancelled" }, { id: rs.id }));
  await only("add to rsvps directly", [], row("rsvps", { event_id: ev.id, name: "x", status: "going" }));
  await only("delete rsvps", [], del("rsvps"));
  await only("add an album to a web event", webTeam, row("albums", { slug: "n-w", title: "x", event_id: old.id }));
  await only("add an album without an event", cores, row("albums", { slug: "n-w", title: "x" }));
  await only("edit a web album", webTeam, set("albums", { title: "y" }, { id: al.id }));
  await only("delete albums", cores, del("albums"));
  await only("add a photo to a web album", webTeam, row("photos", pic(al)));
  await only("edit a web photo", webTeam, set("photos", { alt: "y" }, { id: ph.id }));
  await only("delete a web photo", webTeam, (tx) => tx`delete from photos where id = ${ph.id}`);
  await only("write a message directly", [], row("messages", { topic: "x", name: "x", email: "x", body: "x" }));
  await only("handle a message", cores, set("messages", { state: "done" }, { id: msg.id }));
  await only("rewrite a message", [], set("messages", { body: "y" }, { id: msg.id }));
  await only("delete a message", cores, del("messages"));
  for (const [table, value, change] of [["alumni", alum({}), { name: "y" }], ["companies", { name: "d", logo: "/x" }, { logo: "/y" }], ["site_blocks", { key: "other", value: 1 }, { updated_at: soon }]]) {
    await only(`add ${table}`, cores, row(table, value)); await only(`edit ${table}`, cores, (tx) => tx`update ${tx(table)} set ${tx(change)}`); await only(`delete ${table}`, cores, del(table));
  }
  for (const table of ["mail_queue", "rate_hits", "history_log", "term_people", "certificates", "applications", "membership"]) await only(`delete from ${table}`, [], del(table));
  await only("queue mail", [], row("mail_queue", { to_email: "x", kind: "x" }));
  await only("write history", [], row("history_log", { action: "x", table_name: "x" }));
  await only("change history", [], (tx) => tx`update history_log set label = null`);
  const drRow = { slug: "n-d", title: "x", opens_at: past, closes_at: soon, domains: ["web"] };
  await only("add a drive", tops, row("drives", drRow));
  await only("add a drive that is already released", [], row("drives", { ...drRow, state: "released" }));
  await only("release a drive by editing it", [], set("drives", { state: "released" }, { id: dr.id }));
  await only("edit a drive", tops, set("drives", { title: "y" }, { id: dr.id }));
  await only("edit a released drive", [], set("drives", { state: "open" }, { id: drDone.id }));
  await only("delete a draft drive", tops, (tx) => tx`delete from drives where id = ${drDraft.id}`);
  await only("delete an open drive", [], (tx) => tx`delete from drives where id = ${dr.id}`);
  await only("add a web slot", webLeads, row("slots", { drive_id: dr.id, domain: "web", starts_at: soon, place: "x" }));
  await only("edit a web slot", webLeads, set("slots", { place: "y" }, { id: slot.id }));
  await only("delete a web slot", webLeads, (tx) => tx`delete from slots where id = ${slot.id}`);
  await only("add an application directly", [], (tx, who) => row("applications", { drive_id: dr.id, person_id: id[who] ?? id.guest, domain: "web" })(tx));
  await only("change an application directly", [], (tx) => tx`update applications set stage = 'interview'`);
  await only("decide on a web application", webLeads, set("reviews", { decision: "yes" }, { application_id: ap.id }));
  await only("decide first on an ai-ml application", ["lead2", ...tops], row("reviews", { application_id: apAi.id, decision: "yes" }));
  await only("score a web application", ["lead", ...tops], (tx, who) => row("scores", { application_id: ap.id, by_person: id[who] ?? id.guest, score: 5 })(tx));
  await only("delete reviews", [], del("reviews")); await only("delete scores", [], del("scores"));
  await only("give a certificate for a web event", webTeam, row("certificates", { event_id: old.id, name: "x", kind: "spoke" }));
  await only("take a certificate back", webTeam, set("certificates", { revoked_at: soon }, { id: cert.id }));
  await only("choose a certificate's code", [], row("certificates", { event_id: old.id, name: "x", kind: "spoke", code: "AAAA" }));
  await only("change who a certificate is for", [], set("certificates", { person_id: id.guest }, { id: cert.id }));
  const sponsorTeam = tops;
  await only("add a sponsor", sponsorTeam, row("sponsors", { name: "x" })); await only("edit a sponsor", sponsorTeam, set("sponsors", { name: "y" }, { id: sp.id })); await only("delete a sponsor", sponsorTeam, del("sponsors"));
  await only("add a promise", sponsorTeam, row("sponsor_promises", { sponsor_id: sp.id, what: "x" })); await only("edit a promise", sponsorTeam, (tx) => tx`update sponsor_promises set what = 'y'`); await only("delete a promise", sponsorTeam, del("sponsor_promises"));
  await only("add a web task", webCare, row("tasks", { title: "x", domain: "web" })); await only("add a chapter task", cores, row("tasks", { title: "x", domain: null }));
  await only("move a web task along", ["member", ...webCare], set("tasks", { state: "doing" }, { id: tk.id })); await only("rewrite a web task", webCare, set("tasks", { title: "y" }, { id: tk.id })); await only("delete a web task", webCare, (tx) => tx`delete from tasks where id = ${tk.id}`);
  await only("add a web meeting", webCare, row("meetings", { title: "x", domain: "web", starts_at: soon })); await only("add a chapter meeting", cores, row("meetings", { title: "x", domain: null, starts_at: soon }));
  await only("edit a web meeting", webCare, set("meetings", { title: "y" }, { id: mt.id })); await only("delete a web meeting", webCare, (tx) => tx`delete from meetings where id = ${mt.id}`);
  await only("mark who came", webCare, row("meeting_people", { meeting_id: mt.id, person_id: id.colead })); await only("unmark who came", webCare, del("meeting_people"));

  await only("mark who came to a chapter meeting", ["admin", "admin2", "adminLead", ...cores], row("meeting_people", { meeting_id: mtAll.id, person_id: id.member }));
  await only("add an ai-ml meeting", ["lead2", "adminLead", ...tops], row("meetings", { title: "x", domain: "ai-ml", starts_at: soon }));
  await only("start minutes for web", webCare, async (tx) => { await tx`delete from meeting_people`; return tx`insert into minutes (meeting_id, discussed) values (${mt.id}, 'x')`; });
  await only("change web's minutes", webCare, set("minutes", { decided: "y" }, { meeting_id: mtDraft.id }));
  await only("add web's minutes to the history", webCare, set("minutes", { published_at: ended }, { meeting_id: mtDraft.id }));
  await only("delete minutes by themselves", [], del("minutes"));
  await only("assign an admin", ["adminLead", ...tops], row("domain_admins", { domain: "web", person_id: id.admin2 }));
  await only("take an admin off a domain", ["adminLead", ...tops], del("domain_admins"));
  await only("change an assignment by hand", [], (tx) => tx`update domain_admins set domain = 'ai-ml'`);
  await only("add a budget", tops, row("budgets", { event_id: old.id, planned_paise: 1 })); await only("edit a budget", tops, (tx) => tx`update budgets set planned_paise = 2`); await only("delete a budget", tops, del("budgets"));
  await only("add a bill to a web event", tops, row("bills", billRow(ev))); await only("add a bill without an event", tops, row("bills", billRow(null)));
  await only("mark a bill paid", tops, set("bills", { state: "paid_back" }, { id: bill.id })); await only("add a bill that is already paid back", tops, row("bills", billRow(ev, { state: "paid_back" }))); await only("delete a bill", tops, del("bills"));
  await only("rename a year", tops, (tx) => tx`update terms set name = 'other'`); await only("delete a year", [], del("terms")); await only("reopen or close a year by hand", [], (tx) => tx`update terms set ended_at = now()`);
  await only("open a second year", [], row("terms", { name: "2030-31" }));
  await only("rewrite a past team", [], (tx) => tx`update term_people set name = 'x'`);

  // Attacks on people --------------------------------------------------------------------------------------------------
  section("climbing the ladder");
  const ranks = ["guest", "member", "lead", "core", "vice_president", "president"];
  const me = (who, value) => set("people", value, { id: id[who] });
  for (const who of ["fresh", "guest", "waiting", "declined", "alumni", "member", "admin", "lead", "adminLead", "core", "vice"]) {
    for (const access of ["member", "lead", "core", "vice_president", "president"]) if (ranks.indexOf(access) > ranks.indexOf(cast[who][0])) await refused(`make themself ${access}`, who, me(who, { access }));
  }
  for (const who of ["fresh", "guest", "waiting", "declined", "alumni"]) await refused("approve themself", who, me(who, { status: "approved" }), "not_allowed");
  await refused("approve themself in two fields at once", "waiting", me("waiting", { status: "approved", access: "member" }), "not_allowed");
  await refused("come back alone", "alumni", me("alumni", { status: "waiting" }), "not_allowed");
  for (const who of ["fresh", "guest", "declined", "alumni"]) await refused("ask to join by editing their own row", who, me(who, { status: "waiting" }), "not_allowed");
  await allowed("finish the welcome page", "fresh", me("fresh", { status: "student", name: "Real Name", year: 1 }));
  for (const who of ["fresh", "guest", "waiting", "declined"]) await refused("let themself apply", who, me(who, { may_apply: true }), "not_allowed");
  await refused("pick a domain without asking", "guest", me("guest", { domain: "web" }), "domain_is_fixed");
  await refused("give themself a title", "member", me("member", { role_title: "President" }), "not_allowed");
  await refused("sort themself first", "member", me("member", { sort: 1 }), "not_allowed");
  await refused("rename after approval", "member", me("member", { name: "joke" }), "name_is_fixed");
  await refused("move to another domain", "member", me("member", { domain: "ai-ml" }), "domain_is_fixed");
  await refused("move to another domain", "lead", me("lead", { domain: "ai-ml" }), "domain_is_fixed");
  await allowed("edit their year and links", "member", me("member", { year: 4, github: "https://github.com/x", avatar: "/local-files/avatars/a.webp" }));
  await refused("take somebody else's id", "member", me("member", { id: randomUUID() }));
  await refused("sign their own approval", "member", me("member", { approved_by: id.president }));
  for (const avatar of ["https://evil.example/a.gif", "//evil.example/a", "/api/sign-out", "javascript:alert(1)", "https://x.supabase.co.evil.example/storage/v1/object/public/avatars/a", "data:image/svg+xml,x"]) await refused(`use ${avatar} as a photo`, "member", me("member", { avatar }));
  for (const linkedin of ["https://evil.example/linkedin.com/", "javascript:alert(1)//linkedin.com/", `https://linkedin.com/${"x".repeat(300)}`]) await refused(`use ${linkedin.slice(0, 40)} as a link`, "member", me("member", { linkedin }));
  await sys`update people set avatar = '/local-files/avatars/theirs.webp' where id = ${id.member2}`;
  for (const avatar of ["/local-files/avatars/theirs.webp", "/local-files/avatars/alumni/a.webp", "/local-files/avatars/../photos/a.webp"]) await refused(`claim ${avatar}, which would be deleted with their account`, "member", me("member", { avatar }));
  await refused("edit somebody else", "member", me("member2", { year: 1 }));
  await only("approve someone who applied to web", ["lead", "colead", ...tops], me("waiting", { status: "approved" }));
  await only("decline someone who applied to web", ["lead", "colead", ...tops], (tx, who) => (who === "waiting" ? tx`select 1 where false` : me("waiting", { status: "declined" })(tx)));
  await only("bring someone back from alumni", tops, me("alumni", { status: "approved" }));
  await only("take someone off the team", tops, me("member", { status: "declined" }));
  await only("let one person apply", tops, me("guest", { may_apply: true }));
  same("approval signs itself and makes a member", (await as("president", (tx) => tx`update people set status = 'approved' where id = ${id.waiting} returning access, approved_by`)).rows, [{ access: "member", approved_by: id.president }]);
  same("a no takes the invitation back", (await as("president", async (tx) => { await tx`update people set may_apply = true where id = ${id.waiting}`; return tx`update people set status = 'declined' where id = ${id.waiting} returning may_apply`; })).rows, [{ may_apply: false }]);
  await refused("move a person to another domain", "lead", me("member", { domain: "ai-ml" }));
  await refused("move a person out of every domain", "lead", me("member", { domain: null }));
  await refused("pull a person into their domain", "lead2", me("member", { domain: "ai-ml" }));
  await refused("make someone a lead", "lead", me("member", { access: "lead" }), "not_allowed");
  await refused("remove the president of their domain", "lead", me("president", { status: "declined" }), "not_allowed");
  await refused("give titles", "lead", me("member", { role_title: "x" }), "not_allowed");
  await only("mark a member as alumni", tops, me("member", { status: "alumni" }));
  await refused("make someone a lead", "core", me("member", { access: "lead" }));
  await refused("remove the president", "core", me("president", { status: "alumni" }));
  await refused("remove another core member", "core", me("core2", { status: "alumni" }));
  await allowed("add a draft and get it back", "lead", (tx) => tx`insert into events ${tx({ slug: "fresh-draft", title: "x", kind: "talk", domain: "web", starts_at: soon, ends_at: later, summary: "x" })} returning id`);
  for (const access of ["member", "lead", "core", "president"]) await refused(`add a ready-made ${access}`, "core", row("people", { name: "x", access, status: "approved" }));
  await allowed("add a ready-made lead", "president", row("people", { name: "x", access: "lead", status: "approved" }));
  await allowed("change roles", "president", me("member", { access: "lead", role_title: "Lead" }));
  await sys`update people set role_title = 'Web lead', sort = 5 where id = ${id.lead}`;
  same("whoever leaves loses their title too", (await as("president", async (tx) => { await tx`update people set status = 'alumni' where id = ${id.lead}`; return tx`update people set status = 'approved' where id = ${id.lead} returning role_title, sort, access`; })).rows, [{ role_title: "Member", sort: 100, access: "member" }]);
  same("a new name reaches every pass that has no certificate yet", (await as("president", async (tx) => { await tx`update people set name = 'New Name' where id = ${id.member}`; return tx`select e.slug, r.name from rsvps r join events e on e.id = r.event_id where r.person_id = ${id.member} order by 1`; })).rows, [{ slug: "ai-talk", name: "New Name" }, { slug: "old-talk", name: "New Name" }]);
  await as("lead", (tx) => tx`update people set status = 'declined' where id = ${id.waiting}`, true);
  check("the history says where somebody went", (await sys`select changed from history_log where table_name = 'people' and row_id = ${id.waiting} order by id desc limit 1`)[0].changed.includes("status:declined"));
  await sys`update people set status = 'waiting', decided_by = null, decided_at = null where id = ${id.waiting}`;
  // A lead answers for their own domain, and nothing more.
  same("a lead's yes is signed by the lead", (await as("lead", (tx) => tx`update people set status = 'approved' where id = ${id.waiting} returning access, approved_by, decided_by`)).rows, [{ access: "member", approved_by: id.lead, decided_by: id.lead }]);
  const thenBack = (answer) => async (tx) => { await tx`update people set status = ${answer} where id = ${id.waiting}`; return tx`update people set status = 'waiting' where id = ${id.waiting}`; };
  for (const answer of ["approved", "declined"]) await allowed(`take back their own ${answer}`, "lead", thenBack(answer));
  await refused("give a person who applied more than membership", "lead", me("waiting", { status: "approved", access: "lead" }), "not_allowed");
  await refused("approve someone into another domain", "lead", me("waiting", { status: "approved", domain: "ai-ml" }));
  await refused("approve someone who applied elsewhere", "lead2", me("waiting", { status: "approved" }));
  await refused("take back a no that wasn't theirs", "lead", me("declined", { status: "waiting" }), "not_allowed");
  await refused("turn a no into a yes", "lead", me("declined", { status: "approved" }), "not_allowed");
  await refused("put a member they didn't approve back in waiting", "lead", me("member", { status: "waiting" }), "not_allowed");
  await sys`update people set decided_by = ${id.lead}, decided_at = now() - interval '2 hours' where id = ${id.member}`;
  await refused("take back their yes after an hour", "lead", me("member", { status: "waiting" }), "not_allowed");
  await sys`update people set decided_at = now() where id = ${id.member}`;
  await refused("decline someone who is in already", "lead", me("member", { status: "declined" }), "not_allowed");
  await refused("take back somebody else's yes", "colead", me("member", { status: "waiting" }), "not_allowed");
  await sys`update people set decided_by = null, decided_at = null where id = ${id.member}`;
  await refused("sign an answer for somebody else", "lead", me("waiting", { status: "approved", decided_by: id.president }));
  for (const who of ["admin", "adminLead"]) await refused("approve someone for a domain they look after", who, me("waiting", { status: "approved" }));
  // The vice president stops one step below the president.
  for (const change of [{ access: "member" }, { status: "alumni" }, { status: "declined" }, { name: "x" }, { domain: "ai-ml" }]) await refused(`change the president (${Object.keys(change)})`, "vice", me("president", change), "not_allowed");
  for (const access of ["vice_president", "president"]) { await refused(`make somebody ${access}`, "vice", me("member", { access }), "not_allowed"); await refused(`add a ready-made ${access}`, "vice", row("people", { name: "x", access, status: "approved" }), "not_allowed"); }
  await refused("hand over the year", "vice", (tx) => tx`select app.hand_over('2026-27', ${id.core}, '{}')`, "not_allowed");
  await allowed("make someone core team", "vice", me("member", { access: "core" })); await allowed("take the core team's access away", "vice", me("core", { access: "member" }));
  await allowed("make a vice president", "president", me("member", { access: "vice_president" })); await allowed("change the vice president", "president", me("vice", { access: "member" }));
  const bare = await make("people", { name: "bare president", access: "president", status: "approved" });
  await refused("give a president's row an address, and sign in with it", "vice", row("people_private", { person_id: bare.id, email: "third@kiit.ac.in" }));
  await sys`delete from people where id = ${bare.id}`;
  const early = await make("people", { name: "early lead", access: "lead", status: "approved", domain: "web" }), plainNew = await make("people", { name: "early member", access: "member", status: "approved" });
  const address = (p) => row("people_private", { person_id: p.id, email: "second@kiit.ac.in" });
  await only("give a new person an address", tops, address(plainNew));
  await allowed("give a new lead an address", "president", address(early));
  await refused("link an address to an account", "president", row("people_private", { person_id: plainNew.id, email: "second@kiit.ac.in", user_id: user.nobody }));
  await refused("remove every president at once", "president", (tx) => tx`update people set access = 'member' where access = 'president'`, "last_president");
  for (const change of [{ access: "member" }, { status: "alumni" }, { status: "declined", access: "guest" }]) await refused(`leave the chapter without a president (${Object.keys(change)})`, "president", me("president", change), "last_president");
  const tricks = async (tx) => { await tx`select set_config('app.trusted', '1', true)`; return tx`update people set access = 'president' where id = ${id.member}`; };
  await refused("switch the guard off with a setting", "member", tricks, "not_allowed");
  same("a signed-in request is never the system", (await as("member", (tx) => tx`select app.is_system() as s`)).rows, [{ s: false }]);
  same("nor is a stranger's", (await as("anon", (tx) => tx`select app.is_system() as s`)).rows, [{ s: false }]);
  same("the site's own connection is", (await sys`select app.is_system() as s`)[0].s, true);
  const service = async (work) => { let out; await sys.begin(async (tx) => { await tx`set local role service_role`; out = await work(tx); throw new Undo(); }).catch((e) => { if (!(e instanceof Undo)) out = e.message; }); return out; };
  check("service_role doesn't trip over the people guard", Array.isArray(await service((tx) => tx`update people set access = 'lead' where id = ${id.member}`)));
  for (const [call, args] of [["arrive", "gen_random_uuid(), 'x@kiit.ac.in', 'x'"], ["forget_person", `'${id.member}'`], ["nightly", ""], ["queue_mail", "'x', 'x', '{}'"], ["rate_ok", "'x', 1, 1"], ["fill_seats", `'${ev.id}'`], ["pass_facts", "null, null"]])
    for (const who of ["anon", "member", "president"]) await refused(`call ${call}`, who, (tx) => tx.unsafe(`select app.${call}(${args})`));

  // Forging and moving -------------------------------------------------------------------------------------------------
  section("forging and moving");
  const signs = async (what, who, work, want) => { const r = await as(who, work); same(what, r.ok ? Object.values(r.rows[0]) : r.error, want); };
  await signs("an event is signed by whoever adds it", "lead", (tx) => tx`insert into events ${tx({ ...evRow("web"), created_by: id.president })} returning created_by`, [id.lead]);
  await signs("an event keeps its author", "colead", (tx) => tx`update events set created_by = ${id.colead} where id = ${ev.id} returning created_by`, [id.lead]);
  await signs("a photo is signed by whoever adds it", "colead", (tx) => tx`insert into photos ${tx(pic(al, { added_by: id.lead }))} returning added_by`, [id.colead]);
  await signs("a photo keeps its author", "colead", (tx) => tx`update photos set added_by = ${id.colead} where id = ${ph.id} returning added_by`, [id.lead]);
  await signs("a bill is signed by whoever adds it", "vice", (tx) => tx`insert into bills ${tx(billRow(ev, { added_by: id.president }))} returning added_by`, [id.vice]);
  await signs("a bill keeps its author", "vice", (tx) => tx`update bills set added_by = ${id.vice} where id = ${bill.id} returning added_by`, [id.lead]);
  await signs("a task is signed by whoever adds it", "lead", (tx) => tx`insert into tasks ${tx({ title: "x", domain: "web", created_by: id.president })} returning created_by`, [id.lead]);
  await signs("a meeting is signed by whoever adds it", "lead", (tx) => tx`insert into meetings ${tx({ title: "x", domain: "web", starts_at: soon, created_by: id.president })} returning created_by`, [id.lead]);
  await signs("a meeting keeps its author", "colead", (tx) => tx`update meetings set created_by = ${id.colead} where id = ${mt.id} returning created_by`, [id.lead]);
  await signs("a decision is signed by whoever makes it", "lead", (tx) => tx`update reviews set decision = 'yes', decided_by = ${id.core} where application_id = ${ap.id} returning decided_by`, [id.lead]);
  await signs("a certificate is signed by whoever gives it", "lead", (tx) => tx`insert into certificates ${tx({ event_id: old.id, name: "x", kind: "spoke", issued_by: id.president })} returning issued_by`, [id.lead]);
  await signs("a certificate made from a pass belongs to its holder", "lead", (tx) => tx`insert into certificates ${tx({ event_id: ev.id, rsvp_id: rs.id, person_id: id.lead, name: "x", kind: "won" })} returning person_id`, [id.guest]);
  await refused("use another event's pass for a certificate", "lead", row("certificates", { event_id: old.id, rsvp_id: rsAi.id, name: "x", kind: "won" }), "not_allowed");
  await refused("score in somebody else's name", "lead", row("scores", { application_id: ap.id, by_person: id.core, score: 5 }));
  await refused("change somebody else's score", "lead", (tx) => tx`update scores set score = 5 where application_id = ${ap.id}`);
  await refused("move an event to another domain", "lead", set("events", { domain: "ai-ml" }, { id: ev.id }), "not_your_domain");
  await refused("make an event the whole chapter's", "lead", set("events", { domain: null }, { id: ev.id }), "not_your_domain");
  await refused("take another domain's event", "lead2", set("events", { domain: "ai-ml" }, { id: ev.id }));
  await sys`update events set domain = 'ai-ml' where id = ${ev.id}`;
  await refused("take back an event they made, once core has moved it", "lead", set("events", { domain: "web" }, { id: ev.id }));
  await refused("read RSVPs of an event they made, once core has moved it", "lead", (tx) => tx`select code from rsvps where event_id = ${ev.id}`);
  await sys`update events set domain = 'web' where id = ${ev.id}`;
  await refused("move an album to another domain's event", "lead", set("albums", { event_id: evNone.id }, { id: al.id }));
  await refused("move a photo into another domain's album", "lead", set("photos", { album_id: alAi.id }, { id: ph.id }));
  await refused("use an outside address as a photo", "lead", row("photos", pic(al, { src: "https://evil.example/x.gif" })));
  const file = (album, name = "a.webp") => ({ src: `/local-files/photos/${album.id}/${name}` });
  await allowed("add an uploaded photo", "lead", row("photos", pic(al, file(al))));
  for (const src of [file(alAi).src, "/local-files/photos/logos/a.webp", file(al, `../${alAi.id}/a.webp`).src]) await refused("list a file that isn't their album's, which would be deleted with the photo", "lead", row("photos", pic(al, { src })));
  await refused("move a slot to another domain", "lead", set("slots", { domain: "ai-ml" }, { id: slot.id }));
  await refused("move a meeting to another domain", "lead", set("meetings", { domain: "ai-ml" }, { id: mt.id }));
  await refused("move a meeting to the whole chapter", "lead", set("meetings", { domain: null }, { id: mt.id }));
  for (const domain of ["ai-ml", null]) await refused(`move a task they made to ${domain ?? "the whole chapter"}`, "lead", set("tasks", { domain }, { id: tk.id }), "not_allowed");
  await refused("hand their task to someone else", "member", set("tasks", { owner_id: id.member2 }, { id: tk.id }), "not_allowed");
  await refused("take a task", "member", set("tasks", { owner_id: id.member }, { id: tkAll.id }));
  await allowed("move along a task given to them in another domain", "member", set("tasks", { state: "done" }, { id: tkAi.id }));
  await refused("see a task before being approved", "guest", (tx) => tx`select id from tasks where id = ${tkGuest.id}`);
  await refused("rewrite a task from when they were a lead", "member2", set("tasks", { title: "y" }, { id: tkEx.id }), "not_allowed");
  await signs("nobody backdates a finished task", "member", (tx) => tx`update tasks set state = 'done', done_at = '2020-01-01' where id = ${tk.id} returning done_at > now() - interval '1 minute' as fresh`, [true]);
  await refused("point a bill at another event's file", "vice", row("bills", billRow(ev, { file_path: "ai/two.webp" })));
  await refused("climb out of the bills folder", "vice", row("bills", billRow(ev, { file_path: "../photos/x.webp" })));
  await refused("add a bill to another domain's event", "lead", row("bills", billRow(evAi)));
  await refused("show an alumnus who didn't say yes", "core", row("alumni", alum({ published: true })));

  section("administration, meetings and minutes");
  const assign = (domain, person) => row("domain_admins", { domain, person_id: id[person] });
  await refused("give a domain to someone outside Administration", "adminLead", assign("ai-ml", "member"), "not_an_admin");
  await refused("assign an admin to Administration itself", "adminLead", assign("administration", "admin"));
  await refused("give themself another domain", "admin", assign("ai-ml", "admin"));
  await signs("an assignment is signed by whoever makes it", "adminLead", (tx) => tx`insert into domain_admins (domain, person_id) values ('ai-ml', ${id.admin2}) returning assigned_by`, [id.adminLead]);
  await addPerson("admin3", "member", "approved", "administration");
  same("three assigned at once leave two", [(await Promise.all(["admin", "admin2", "admin3"].map((who) => as("adminLead", assign("game", who), true)))).map((r) => r.error ?? "ok").sort(), (await sys`select count(*)::int as n from domain_admins where domain = 'game'`)[0].n], [["ok", "ok", "two_already"], 2]);
  await sys`delete from domain_admins where domain = 'game'`; await sys`delete from people where id = ${id.admin3}`;
  same("leaving Administration ends it", (await as("president", async (tx) => { await tx`update people set domain = 'web' where id = ${id.admin}`; return tx`select count(*)::int as n from domain_admins`; })).rows, [{ n: 0 }]);
  const health = (domains) => (tx) => tx`select * from app.domain_health(${domains}::text[])`;
  const asks = async (who) => (await as(who, health(["web", "ai-ml", "administration"]))).rows.map((r) => r.domain);
  same("who gets numbers for which domain", Object.fromEntries(await Promise.all(["member", "lead", "admin", "admin2", "adminLead", "core", "vice"].map(async (who) => [who, await asks(who)]))), { member: [], lead: ["web"], admin: ["web"], admin2: [], adminLead: ["web", "ai-ml", "administration"], core: [], vice: ["web", "ai-ml", "administration"] });
  const { next_meeting, last_meeting, ...web1 } = (await as("admin", health(["web"]))).rows[0];
  same("the numbers for web", web1, { domain: "web", members: 5, leads: 3, waiting: 1, waiting_days: 0, open_tasks: 2, late_tasks: 0, no_minutes: 1, coming_events: 1, draft_events: 1 });
  check("and its meetings", +next_meeting === +mt.starts_at && +last_meeting <= +ended, `${next_meeting} ${last_meeting}`);
  for (const who of ["admin", "adminLead"]) for (const [what, table] of [["applications", "applications"], ["what applicants wrote", "member_requests"], ["RSVPs", "rsvps"], ["messages", "messages"], ["bills", "bills"], ["sponsors", "sponsors"]]) await refused(`read ${what}`, who, (tx) => tx`select 1 from ${tx(table)}`);
  await refused("edit an event of a domain they look after", "admin", set("events", { title: "y" }, { id: ev.id }));
  await refused("give a web task to someone outside web", "admin", row("tasks", { title: "x", domain: "web", owner_id: id.member2 }), "not_allowed");
  await allowed("give a web task to someone in web", "admin", row("tasks", { title: "x", domain: "web", owner_id: id.member }));
  await refused("move a meeting to a domain they don't look after", "admin", set("meetings", { domain: "ai-ml" }, { id: mt.id }));
  await refused("read a draft of the minutes", "member", (tx) => tx`select 1 from minutes where meeting_id = ${mtDraft.id}`);
  await allowed("read minutes in the history", "member", (tx) => tx`select 1 from minutes where meeting_id = ${mtPast.id}`);
  await refused("read another domain's minutes", "member2", (tx) => tx`select 1 from minutes`);
  await refused("publish minutes before the meeting", "admin", row("minutes", { meeting_id: mt.id, discussed: "x", published_at: soon }), "not_yet");
  await refused("publish empty minutes", "admin", set("minutes", { discussed: " ", published_at: soon }, { meeting_id: mtDraft.id }), "empty_minutes");
  await refused("move minutes to another meeting", "admin", set("minutes", { meeting_id: mt.id }, { meeting_id: mtDraft.id }));
  await signs("minutes are signed by whoever writes them, with the real time", "admin", (tx) => tx`update minutes set published_at = '2020-01-01' where meeting_id = ${mtDraft.id} returning written_by, published_at > now() - interval '1 minute' as fresh`, [id.admin, true]);
  const inFolder = (m, name = randomUUID()) => ({ file_path: `${m.id}/${name}.pdf`, file_name: "mom.pdf", file_size: 1000 });
  await only("attach a file to web's minutes", webCare, set("minutes", inFolder(mtDraft), { meeting_id: mtDraft.id }));
  await allowed("publish minutes that are only a file", "admin", set("minutes", { discussed: null, published_at: soon, ...inFolder(mtDraft) }, { meeting_id: mtDraft.id }));
  for (const [what, change] of [["another meeting's folder", inFolder(mtPast)], ["a path that climbs out", { ...inFolder(mtDraft), file_path: `${mtDraft.id}/../../bills/x.pdf` }], ["a program", { ...inFolder(mtDraft), file_path: `${mtDraft.id}/${randomUUID()}.exe` }], ["3 MB", { ...inFolder(mtDraft), file_size: 3e6 }], ["no name", { ...inFolder(mtDraft), file_name: null }]]) await refused(`attach a file with ${what}`, "admin", set("minutes", change, { meeting_id: mtDraft.id }));
  await allowed("give a chapter task to anyone", "core", row("tasks", { title: "x", domain: null, owner_id: id.member2 }));
  await refused("add a task for a domain", "core", row("tasks", { title: "x", domain: "web" }));
  for (const change of [{ role_title: "President" }, { name: "x" }, { year: 1 }, { domain: "administration" }]) await refused(`change a member (${Object.keys(change)})`, "core", me("member", change));
  await refused("give themself a new title", "core", me("core", { role_title: "President" }), "not_allowed"); await refused("move into Administration", "core", me("core", { domain: "administration" }), "domain_is_fixed");
  const where = (more) => row("meetings", { title: "x", domain: "web", starts_at: soon, ...more });
  await allowed("set up a call before the link exists", "lead", where({ mode: "online" })); await allowed("set up a meeting in a room and on a call", "lead", where({ mode: "hybrid", place: "Lab 2", link: "https://meet.example/x" }));
  for (const [what, more] of [["a room for a call", { mode: "online", place: "Lab 2" }], ["a link for a room", { mode: "offline", link: "https://x.example" }], ["a link that isn't https", { mode: "online", link: "javascript:alert(1)" }], ["a way that doesn't exist", { mode: "phone" }], ["five minutes", { long: 5 }]]) await refused(`set up a meeting with ${what}`, "lead", where(more));

  // Functions --------------------------------------------------------------------------------------------------------
  section("passes and check-in");
  const fn = (text, ...args) => (tx) => tx.unsafe(`select * from app.${text}`, args);
  await refused("cancel somebody else's pass", "member2", fn("cancel_rsvp($1)", rs.code), "not_allowed");
  await refused("cancel somebody's pass from an account with no person", "nobody", fn("cancel_rsvp($1)", rs.code), "not_allowed");
  await refused("cancel another domain's passes", "lead2", fn("cancel_rsvp($1)", rs.code), "not_allowed");
  await refused("give back a seat of their own", "guest", fn("cancel_rsvp($1)", rs.code), "seat_is_final");
  await sys`update rsvps set status = 'waitlist' where id = ${rs.id}`;
  await allowed("leave the waitlist", "guest", fn("cancel_rsvp($1)", rs.code));
  await sys`update rsvps set status = 'going' where id = ${rs.id}`;
  await allowed("cancel a pass for their event", "lead", fn("cancel_rsvp($1)", rs.code));
  for (const who of ["nobody", "guest", "member2"]) await refused("cancel a pass that belongs to no account", who, fn("cancel_rsvp($1)", rsLoose.code), "not_allowed");
  await refused("cancel a pass that doesn't exist", "guest", fn("cancel_rsvp($1)", "nope"), "unknown_pass");
  const bookAs = (e) => fn("book($1, null, null, null)", e.id);
  await refused("book", "anon", bookAs(ev)); await refused("book without a person", "nobody", bookAs(ev), "sign_in_needed");
  await refused("book a draft", "member", bookAs(draft), "event_closed"); await refused("book what is over", "member", bookAs(old), "event_closed");
  for (const who of ["fresh", "guest", "waiting", "declined", "alumni", "member"]) same(`${who} with a KIIT account can book, under their own name and address`, (await as(who, bookAs(evNone))).rows.map((r) => [r.name, r.email, r.person_id]), [[who, `${who}@kiit.ac.in`, id[who]]]);
  same("booking twice gives the same pass", (await as("guest", bookAs(ev))).rows[0]?.code, rs.code);
  same("not even the site itself can book for somebody without an account", await sys`select * from app.book(${ev.id}, null, null, null)`.then(() => "booked", (e) => e.message), "sign_in_needed");
  await sys`update people_private set email = 'guest@gmail.com' where person_id = ${id.guest}`;
  await refused("book with an address from outside KIIT", "guest", bookAs(evNone), "not_kiit");
  await sys`update people_private set email = 'guest@kiit.ac.in' where person_id = ${id.guest}`;
  const typed = await event("moving-talk", "web");
  for (const who of ["member", "guest"]) await as(who, bookAs(typed), true);
  const moves = async () => (await sys`select to_email from mail_queue where kind = 'event_moved' and payload ->> 'slug' = 'moving-talk' order by 1`).map((r) => r.to_email);
  await as("lead", set("events", { title: "New words", venue: " " }, { id: typed.id }), true);
  same("new words send no mail", await moves(), []);
  await as("lead", set("events", { venue: "Hall 2" }, { id: typed.id }), true); await as("lead", set("events", { venue: "Hall 3" }, { id: typed.id }), true);
  same("a new place tells each of them, once while that mail waits", await moves(), ["guest@kiit.ac.in", "member@kiit.ac.in"]);
  await sys`update mail_queue set sent_at = now() where kind = 'event_moved'`; await as("lead", set("events", { starts_at: new Date(Date.now() + 36e5) }, { id: typed.id }), true);
  same("a later move tells them again", (await moves()).length, 4);
  await only("check someone in", webTeam, async (tx) => tx`select 1 from app.check_in(${ev.id}, ${rs.code}) c where c ->> 'result' = 'ok'`);
  await only("undo a check-in", webTeam, fn("undo_check_in($1)", rs.id));
  await only("wipe one RSVP", cores, (tx) => tx`select 1 where app.forget_rsvp(${rs.id}) is not null`);
  await only("delete a certificate", cores, (tx) => tx`select 1 where app.delete_certificate(${cert.id})`);
  same("a pass for another event", (await as("lead", fn("check_in($1, $2) as r", ev.id, rsAi.code))).rows, [{ r: { result: "wrong_event" } }]);
  same("a check-in with no event", (await as("core", fn("check_in(null, $1) as r", rs.code))).rows, [{ r: { result: "wrong_event" } }]);
  same("a made-up code", (await as("lead", fn("check_in($1, 'x') as r", ev.id))).rows, [{ r: { result: "unknown" } }]);
  await only("give attendance certificates", webTeam, async (tx) => tx`select 1 where app.issue_attendance(${old.id}) = 1`);
  await refused("give attendance before the end", "lead", fn("issue_attendance($1)", ev.id), "not_over_yet");
  same("checking a certificate shows no address or id", Object.keys((await as("anon", fn("verify_certificate($1) as v", cert.code.toLowerCase()))).rows[0].v).sort(), ["detail", "event", "issuedAt", "kind", "name", "revoked"]);

  section("recruitment");
  const applyAs = (d, domain, why = "x") => fn("apply($1, $2, $3::text::jsonb)", d.id, domain, JSON.stringify({ why, extra: "dropped" }));
  await refused("apply", "anon", applyAs(dr, "web")); await refused("apply without a person", "nobody", applyAs(dr, "web"), "sign_in_needed");
  await refused("apply to a draft", "guest", applyAs(drDraft, "web"), "drive_closed"); await refused("apply after results", "guest", applyAs(drDone, "web"), "drive_closed");
  await refused("apply to a domain that isn't open", "guest", applyAs(dr, "design"), "bad_domain"); await refused("apply to no domain", "guest", applyAs(dr, null), "bad_domain");
  await refused("skip a question", "guest", applyAs(dr, "web", " "), "answer_missing"); await refused("write too much", "guest", applyAs(dr, "web", "x".repeat(21)), "answer_too_long");
  await refused("change answers once in interviews", "waiting", applyAs(dr, "web"), "already_in_interviews");
  await allowed("apply", "guest", applyAs(dr, "web"));
  for (const who of ["lead", "waiting"]) {
    const a = who === "lead" ? apLead : ap;
    await refused("read their own decision", who, (tx) => tx`select decision from reviews where application_id = ${a.id}`);
    await refused("read their own scores", who, (tx) => tx`select score from scores where application_id = ${a.id}`);
    await refused("decide on themself", who, set("reviews", { decision: "yes" }, { application_id: a.id }));
    await refused("invite themself", who, fn("invite_to_interview($1)", a.id), "not_allowed");
    same(`${who} only hears "waiting"`, (await as(who, fn("my_result($1) as r", a.id))).rows, [{ r: "waiting" }]);
  }
  same("after release the applicant hears", (await as("guest", fn("my_result($1) as r", apDone.id))).rows, [{ r: "no" }]);
  same("nobody else can ask", (await as("member", fn("my_result($1) as r", apDone.id))).rows, [{ r: null }]);
  await refused("change a decision after release", "colead", set("reviews", { decision: "yes" }, { application_id: apDone.id }), "already_released");
  await refused("change a score after release", "colead", set("scores", { score: 5 }, { application_id: apDone.id }), "already_released");
  await refused("review their own domain's work on another application by moving the row", "lead", set("reviews", { application_id: apLead.id }, { application_id: apDone.id }));
  await only("invite to a web interview", ["colead", "lead", ...tops], async (tx) => { await tx`select app.invite_to_interview(${ap.id})`; return tx`select 1`; });
  await only("release results", [], fn("release_results($1)", dr.id));
  const take = (a, s) => fn("take_slot($1, $2)", a.id, s.id);
  await refused("take a slot for somebody else", "member", take(ap, slot), "not_allowed"); await refused("take a slot for somebody from an account with no person", "nobody", take(ap, slot), "not_allowed");
  await refused("take a slot before being invited", "member", take(apAi, slotAi), "not_allowed"); await refused("take another domain's slot", "waiting", take(ap, slotAi), "slot_gone");
  await allowed("take a slot", "waiting", take(ap, slot));
  await refused("withdraw somebody else", "member", fn("withdraw($1)", ap.id), "not_allowed"); await refused("withdraw after release", "guest", fn("withdraw($1)", apDone.id), "not_allowed");
  await sys`insert into reviews (application_id, decision) values (${apAi.id}, 'yes')`;
  await as("member", applyAs(dr, "web"), true);
  same("a yes doesn't follow someone into another domain", (await sys`select decision from reviews where application_id = ${apAi.id}`).length, 0);
  const small = await drive("small-drive", "closed"), yes = await apply(small, "declined", "ai-ml"), no = await apply(small, "guest", "web"), gone = await apply(small, "member2", "web", "withdrawn"), leadYes = await apply(small, "lead2", "web");
  for (const [a, decision] of [[yes, "yes"], [no, "no"], [leadYes, "yes"]]) await make("reviews", { application_id: a.id, decision });
  for (const who of ["lead", "adminLead", "core"]) await refused("release results", who, fn("release_results($1)", small.id), "not_allowed");
  same("release counts", (await as("vice", fn("release_results($1) as r", small.id), true)).rows, [{ r: { no: 1, yes: 2 } }]);
  same("a yes makes a member of that domain, a lead stays a lead", [...await sys`select name, access, status, domain from people where id in ${sys([id.declined, id.guest, id.lead2])} order by name`], [{ name: "declined", access: "member", status: "approved", domain: "ai-ml" }, { name: "guest", access: "guest", status: "student", domain: null }, { name: "lead2", access: "lead", status: "approved", domain: "ai-ml" }]);
  same("one mail each, none for who withdrew", (await sys`select kind from mail_queue where dedupe_key like 'result:%' order by kind`).map((r) => r.kind), ["application_no", "application_yes", "application_yes"]);
  await refused("release twice", "president", fn("release_results($1)", small.id), "close_it_first");
  check("the withdrawn one stays withdrawn", (await sys`select stage from applications where id = ${gone.id}`)[0].stage === "withdrawn");
  const back = await drive("back-again", "open"), twice = await apply(back, "member2", "web"), invited = async () => (await sys`select count(*)::int as n from mail_queue where kind = 'interview_invite' and payload ->> 'slug' = 'back-again'`)[0].n;
  const invite = async () => { await as("vice", fn("invite_to_interview($1)", twice.id), true); await as("vice", fn("invite_to_interview($1)", twice.id), true); return invited(); };
  same("one mail for an invitation, however often it's pressed", await invite(), 1);
  await sys`update mail_queue set sent_at = now() where kind = 'interview_invite'`; await as("member2", fn("withdraw($1)", twice.id), true); await as("member2", applyAs(back, "web"), true);
  same("who withdrew and applied again hears again", await invite(), 2);

  section("asking to be a member");
  const ask = (domain = "web", why = "I want to build things") => async (tx) => { await tx`select app.ask_to_join(${domain}, ${why}, '')`; return tx`select 1`; };
  const stands = async (who) => (await sys`select p.status, p.domain, p.access, r.why from people p left join member_requests r on r.person_id = p.id where p.id = ${id[who]}`)[0];
  await sys`update people set status = 'declined', access = 'guest', domain = 'web' where id = ${id.declined}`;
  await refused("ask", "anon", ask()); await refused("ask from an account with no person", "nobody", ask(), "sign_in_needed");
  for (const who of ["fresh", "guest", "declined", "alumni"]) await refused("ask while applications are closed", who, ask(), "applications_closed");
  await refused("ask when already in", "member", ask(), "already_member");
  await as("president", me("guest", { may_apply: true }), true);
  await refused("ask for no domain", "guest", ask(null), "bad_domain"); await refused("ask without a word", "guest", ask("web", "  "));
  await as("guest", ask(), true);
  same("the one person a president picked can ask", await stands("guest"), { status: "waiting", domain: "web", access: "guest", why: "I want to build things" });
  same("asking opens nothing", (await as("guest", (tx) => tx`select app.my_access() as a, (select count(*)::int from tasks) as tasks, (select count(*)::int from meetings) as meetings`)).rows, [{ a: "guest", tasks: 0, meetings: 0 }]);
  await refused("ask while applications are closed", "declined", ask(), "applications_closed");
  await as("guest", ask("ai-ml", "Better words"), true);
  same("they can change it while they wait", await stands("guest"), { status: "waiting", domain: "ai-ml", access: "guest", why: "Better words" });
  await as("guest", async (tx) => { await tx`select app.stop_asking()`; return tx`select 1`; }, true);
  same("and take it back, which leaves nothing behind", await stands("guest"), { status: "student", domain: null, access: "guest", why: null });
  await refused("take back what they never asked", "member", async (tx) => { await tx`select app.stop_asking()`; return tx`select 1`; }, "not_allowed");
  await as("president", (tx) => tx`update membership set open_to_everyone = true`, true);
  for (const who of ["guest", "declined"]) await allowed("ask once a president opens applications", who, ask());
  for (const who of ["fresh", "alumni"]) await refused("ask even then", who, ask(), "applications_closed");
  await as("president", (tx) => tx`update membership set open_to_everyone = false`, true);
  await sys`update people set status = 'approved', access = 'member', domain = 'ai-ml' where id = ${id.declined}`; await sys`update people set may_apply = false where id = ${id.guest}`;

  section("sign-in and leaving");
  const arrive = (mail, name = "2205123_ Asha  Rao") => sys`select app.arrive(${user.nobody}, ${mail}, ${name}) as id`.then((r) => r[0].id, (e) => e.message);
  for (const mail of ["x@gmail.com", "x@kiit.ac.in.evil.example", "x@evilkiit.ac.in", "x@kiit.ac.inn"]) same(`${mail} can't come in`, await arrive(mail), "not_kiit");
  const asha = await arrive("Asha@KIIT.ac.in");
  same("a newcomer starts at the bottom, without the roll number in their name", (await sys`select name, access, status from people where id = ${asha}`)[0], { name: "Asha Rao", access: "guest", status: "new" });
  await sys`select app.queue_mail('asha@kiit.ac.in', 'x', '{"name":"Asha"}')`;
  await sys`insert into rsvps (event_id, person_id, name, email, status) values (${old.id}, ${asha}, 'Asha', 'asha@kiit.ac.in', 'going')`;
  const oneSeat = await event("one-seat", "web", { seats: 1 });
  same("seats left: a number with a limit, nothing without one", (await as("anon", (tx) => tx`select app.seats_left(${oneSeat.id}) as one, app.seats_left(${ev.id}) as open`)).rows, [{ one: 1, open: null }]);
  user.asha = user.nobody; await as("asha", bookAs(oneSeat), true); await as("member", bookAs(oneSeat), true);
  await sys`select app.forget_person(${asha})`;
  same("their seat goes to the next person", [...await sys`select name, email, branch, status from rsvps where event_id = ${oneSeat.id} order by name`], [{ name: "Deleted account", email: null, branch: null, status: "cancelled" }, { name: "member", email: "member@kiit.ac.in", branch: null, status: "going" }]);
  same("leaving removes the name everywhere we look", (await sys`select (select count(*) from people where id = ${asha})::int + (select count(*) from people_private where email like 'asha%')::int + (select count(*) from rsvps where name like 'Asha%' or email like 'asha%')::int + (select count(*) from mail_queue where to_email like 'asha%')::int + (select count(*) from history_log where label like 'Asha%')::int as n`)[0].n, 0);
  await sys`select app.queue_mail('o@example.com', 'rsvp_going', '{"slug":"web-talk"}'), app.queue_mail('o@example.com', 'x', '{"slug":"other"}')`;
  await as("core", fn("forget_rsvp($1)", rsLoose.id), true);
  same("one wiped RSVP says nothing, and only its own mail goes", (await sys`select name, email, status, (select count(*)::int from mail_queue where to_email = 'o@example.com') as mails from rsvps where id = ${rsLoose.id}`)[0], { name: "Details removed", email: null, status: "cancelled", mails: 1 });
  const medal = await make("alumni", alum({ name: "Leaving Medal" })); await sys`delete from alumni where id = ${medal.id}`;
  same("a deleted medal leaves no name in the history", (await sys`select count(*)::int as n from history_log where label = 'Leaving Medal'`)[0].n, 0);
  same("the last president can't delete their account", await sys`select app.forget_person(${id.president})`.then(() => "gone", (e) => e.message), "last_president");
  const ancient = await event("ancient-talk", "web", { starts_at: new Date("2025-01-01"), ends_at: new Date("2025-01-02") });
  await make("rsvps", { event_id: ancient.id, person_id: id.member, name: "member", email: "member@kiit.ac.in", branch: "CSE", status: "going" });
  await sys`select app.nightly()`;
  same("after six months the details are gone", (await sys`select email, branch, person_id from rsvps where event_id = ${ancient.id}`)[0], { email: null, branch: null, person_id: null });
  await refused("hand over", "core", fn("hand_over('2026-27', $1, '{}')", id.core), "not_allowed");
  await refused("hand over to someone who never signed in", "president", fn("hand_over('2026-27', $1, '{}')", early.id), "president_not_ready");
  await refused("hand over to nobody", "president", fn("hand_over('2026-27', null, '{}')"), "president_not_ready");
  await refused("hand over to someone who is leaving", "president", fn("hand_over('2026-27', $1, $2::uuid[])", id.core, [id.core]), "president_is_leaving");
  const after = await as("president", async (tx) => { await tx`select app.hand_over('2026-27', ${id.core}, ${[id.president, id.lead]}::uuid[])`; return tx`select 1`; }, true);
  same("handover works for the president", after.ok, true);
  same("and no admin assigned", (await sys`select count(*)::int as n from domain_admins`)[0].n, 0);
  same("and leaves one president, no other roles, one open year", (await sys`select (select string_agg(name, ',') from people where access > 'member') as top, (select string_agg(name, ',' order by name) from people where status = 'alumni') as left, (select string_agg(name, ',') from terms where ended_at is null) as term`)[0], { top: "core", left: "alumni,lead,president", term: "2026-27" });

  // Races ------------------------------------------------------------------------------------------------------------
  section("races");
  const crowd = Array.from({ length: 50 }, (_, i) => `p${i}`);
  await Promise.all(crowd.map((name) => addPerson(name, "guest", "student", null)));
  const rush = (list, work) => Promise.all(list.map((x, i) => work(x, i)));
  const counts = async (e) => (await sys`select count(*) filter (where status = 'going')::int as going, count(*) filter (where status = 'waitlist')::int as waiting, count(*) filter (where status = 'cancelled')::int as cancelled,
    coalesce(max(created_at) filter (where status = 'going') < min(created_at) filter (where status = 'waitlist'), true) as fair from rsvps where event_id = ${e.id}`)[0];
  const book = (who, e) => as(who, bookAs(e), true);
  const hall = await event("race-hall", "web", { seats: 10 });
  const booked = await rush(crowd, (who) => book(who, hall));
  same("50 people, 10 seats", { failed: booked.filter((r) => !r.ok).length, ...await counts(hall) }, { failed: 0, going: 10, waiting: 40, cancelled: 0, fair: true });
  same("each got one mail", (await sys`select count(*)::int as n from mail_queue where payload ->> 'slug' = 'race-hall'`)[0].n, 50);
  const one = await event("race-same", "web", { seats: 5 });
  await rush(Array(20).fill("p0"), (who) => book(who, one));
  same("one person pressing 20 times takes one seat", (await counts(one)).going, 1);
  const last = await event("race-last", "web", { seats: 1 });
  await rush(crowd, (who) => book(who, last));
  same("the last seat goes to one", (await counts(last)).going, 1);

  const mixed = await event("race-mixed", "web", { seats: 10 });
  await rush(crowd.slice(0, 25), (who) => book(who, mixed));
  const holders = await sys`select code, (select name from people where id = person_id) as who from rsvps where event_id = ${mixed.id} and status = 'going' order by created_at limit 8`;
  const mixedResults = await Promise.all([...holders.map((h) => as("core", fn("cancel_rsvp($1)", h.code), true)), ...crowd.slice(25).map((who) => book(who, mixed))]);
  same("8 cancel while 25 book", { failed: mixedResults.filter((r) => !r.ok).length, ...await counts(mixed) }, { failed: 0, going: 10, waiting: 32, cancelled: 8, fair: true });
  same("the 8 who moved up were told", (await sys`select count(*)::int as n from mail_queue where kind = 'rsvp_promoted' and payload ->> 'slug' = 'race-mixed'`)[0].n, 8);

  const grow = await event("race-grow", "web", { seats: 10 });
  const grown = await Promise.all([...crowd.map((who) => book(who, grow)), ...[12, 15].map((seats) => as("core", set("events", { seats }, { id: grow.id }), true))]);
  await as("core", set("events", { seats: 20 }, { id: grow.id }), true);
  same("seats raised while 50 book", { failed: grown.filter((r) => !r.ok).length, ...await counts(grow) }, { failed: 0, going: 20, waiting: 30, cancelled: 0, fair: true });
  await as("core", set("events", { state: "cancelled" }, { id: grow.id }), true); await as("core", set("events", { seats: 22 }, { id: grow.id }), true);
  same("nobody moves up while it's cancelled", (await counts(grow)).going, 20);
  await as("core", set("events", { state: "published" }, { id: grow.id }), true);
  same("they do once it's back on", (await counts(grow)).going, 22);

  const pass = (await sys`select code from rsvps where event_id = ${hall.id} and status = 'going' limit 1`)[0].code;
  const scans = await rush(Array(20).fill("core"), (who) => as(who, fn("check_in($1, $2) as r", hall.id, pass), true));
  same("20 scans of one pass let one person in", scans.map((s) => s.rows[0]?.r.result).sort().reduce((n, r) => ({ ...n, [r]: (n[r] ?? 0) + 1 }), {}), { already: 19, ok: 1 });

  const big = await drive("race-drive", "open"), tight = await make("slots", { drive_id: big.id, domain: "web", starts_at: soon, place: "x", room_for: 3 });
  const applied = {}; for (const who of crowd.slice(0, 20)) applied[who] = await apply(big, who, "web", "interview");
  const took = await rush(Object.keys(applied), (who) => as(who, take(applied[who], tight), true));
  same("20 people, a slot for 3", [took.filter((r) => r.ok).length, took.filter((r) => r.error === "slot_full").length, (await sys`select count(*)::int as n from applications where slot_id = ${tight.id}`)[0].n], [3, 17, 3]);
  const two = await rush(Array(10).fill("p30"), (who) => as(who, applyAs(big, "web"), true));
  same("applying 10 times at once makes one application", [two.filter((r) => r.ok).length, (await sys`select count(*)::int as n from applications where drive_id = ${big.id} and person_id = ${id.p30}`)[0].n], [10, 1]);

  const fresh = randomUUID(); await sys`insert into auth.users (id, email) values (${fresh}, 'tabs@kiit.ac.in')`;
  const arrivals = await rush(Array(4).fill(0), () => sys`select app.arrive(${fresh}, 'tabs@kiit.ac.in', 'Fresh') as id`.then((r) => r[0].id, (e) => e.message));
  same("four tabs signing in make one person", new Set(arrivals).size, 1);

  const presidents = async () => (await sys`select count(*)::int as n from people where access = 'president' and status = 'approved'`)[0].n;
  let everNone = 0, stuck = 0;
  for (let i = 0; i < 12; i++) {
    await sys`update people set access = 'president', status = 'approved' where id in ${sys([id.core, id.core2])}`;
    const drop = (who, target) => as(who, me(target, { access: "member" }), true), quit = (who) => sys`select app.forget_person(${id[who]})`.catch(() => {});
    const pair = i % 3 === 0 ? [drop("core", "core2"), drop("core2", "core")] : i % 3 === 1 ? [drop("core", "core"), drop("core2", "core2")] : [drop("core", "core2"), as("core2", me("core", { status: "alumni" }), true)];
    const results = await Promise.all(pair);
    if ((await presidents()) !== 1) everNone++;
    if (results.filter((r) => r.ok && r.n).length !== 1) stuck++;
    if (i === 11) {
      await sys`update people set access = 'president', status = 'approved' where id in ${sys([id.core, id.core2])}`;
      await Promise.all([quit("core"), quit("core2")]);
      same("two presidents deleting their accounts together leave one", await presidents(), 1);
    }
  }
  same("two presidents removing each other, 12 times: one always stays", [everNone, stuck], [0, 0]);
  section("");
} catch (e) { failed++; console.log("FAIL", "stopped early:", e); }
finally {
  await Promise.all([sys, web, god].map((c) => c?.end({ timeout: 2 })));
  for (const name of [plain, supa]) await admin.unsafe(`drop database if exists ${name} with (force)`);
  for (const name of [owner, rest]) await admin.unsafe(`drop role if exists ${name}`);
  await admin.end();
}
console.log(failed ? `${failed} FAILED, ${passed} ok` : `all ${passed} checks ok`);
process.exitCode = failed ? 1 : 0;
