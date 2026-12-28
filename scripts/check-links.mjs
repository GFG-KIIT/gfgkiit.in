// Follows every link on the site from BASE and says what's broken: dead pages, #anchors that aren't there, links that only get there by a redirect.
//   BASE=https://new.gfgkiit.in node scripts/check-links.mjs         our own pages
//   BASE=... OUTSIDE=1 node scripts/check-links.mjs                  also asks other sites whether their pages exist
// It reads what the server sends, without running any scripts, and signs in as nobody.
const base = new URL(process.env.BASE ?? "http://localhost:3000").origin;
const OLD = ["/team", "/gallery", "/alumni"];
/** Signing out or in is an action, and these pages send strangers to the sign-in page. That's how they should work. */
const leaveAlone = /^\/(auth|api)(\/|$)/, private_ = /^\/(dashboard|me|welcome)(\/|$)/;
const pages = new Map(); // path -> { status, ids, to, links }
const from = new Map(); // address -> the pages that link to it
const problems = [], notes = [];
const text = (s) => s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"');

async function ask(url, options) {
  for (let i = 0; ; i++) {
    try { return await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { "user-agent": "link-check" }, ...options }); } catch (e) { if (i) return { status: 0, error: e.cause?.code ?? e.name }; }
  }
}
async function visit(path) {
  const page = { status: 0, ids: new Set(), links: [] };
  pages.set(path, page);
  const r = await ask(base + path, { redirect: "manual" });
  page.status = r.status;
  page.error = r.error;
  if (r.status >= 300 && r.status < 400) { page.to = new URL(r.headers.get("location") ?? "/", base + path); return; }
  if (!r.headers?.get("content-type")?.includes("text/html")) { await r.body?.cancel(); return; }
  const html = (await r.text()).replace(/<script\b[\s\S]*?<\/script>/gi, "");
  // A page can also move people on after it has started: Next writes that as a refresh tag.
  const moved = /<meta[^>]+http-equiv="refresh"[^>]+url=([^"]+)"/i.exec(html);
  if (moved) page.to = new URL(text(moved[1]), base + path);
  if (/<meta name="next-error" content="not-found"/i.test(html)) page.status = 404;
  for (const m of html.matchAll(/\sid="([^"]+)"/g)) page.ids.add(text(m[1]));
  for (const m of html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)) page.links.push(text(m[1]));
  for (const m of html.matchAll(/<(?:img|source|link)\b[^>]*?\s(?:src|href)="(\/[^"]*)"/g)) page.links.push(text(m[1]));
}

const outside = new Set(), anchors = [];
let queue = ["/", ...OLD];
const note = (address, page) => from.set(address, (from.get(address) ?? new Set()).add(page));
const map = await ask(`${base}/sitemap.xml`);
if (map.status === 200) for (const m of (await map.text()).matchAll(/<loc>([^<]+)<\/loc>/g)) { const p = new URL(text(m[1])).pathname; queue.push(p); note(p, "sitemap.xml"); }
else problems.push(`sitemap.xml answered ${map.status || map.error}`);

while (queue.length) {
  const batch = [...new Set(queue)].filter((p) => !pages.has(p));
  queue = [];
  for (let i = 0; i < batch.length; i += 6) await Promise.all(batch.slice(i, i + 6).map(visit));
  for (const path of batch) {
    const page = pages.get(path);
    const next = (href, how) => {
      let url;
      try { url = new URL(href, base + path); } catch { problems.push(`${path}: "${href}" isn't an address`); return; }
      if (!/^https?:$/.test(url.protocol)) return;
      if (url.origin !== base) { outside.add(url.href.split("#")[0]); note(url.href.split("#")[0], path); return; }
      if (leaveAlone.test(url.pathname)) return;
      const to = url.pathname + url.search;
      if (how === "link") note(to, path);
      if (url.hash.length > 1) anchors.push({ page: path, to, id: decodeURIComponent(url.hash.slice(1)) });
      queue.push(to);
    };
    page.links.forEach((l) => next(l, "link"));
    if (page.to) next(page.to.href, "redirect");
  }
}

const who = (address) => { const list = [...(from.get(address) ?? [])]; return list.length ? ` (on ${list.slice(0, 3).join(", ")}${list.length > 3 ? ` and ${list.length - 3} more` : ""})` : ""; };
for (const [path, page] of pages) {
  if (page.to) {
    if (OLD.includes(path)) { if (![301, 308].includes(page.status)) problems.push(`${path} is an old address and should move for good, but answered ${page.status}`); }
    else if (!private_.test(path) && from.has(path)) notes.push(`${path} -> ${page.to.pathname}${page.to.hash}${who(path)}`);
  } else if (page.status !== 200) problems.push(`${path} answered ${page.status || page.error}${who(path)}`);
}
for (const { page, to, id } of anchors) {
  let end = pages.get(to);
  for (let i = 0; end?.to && i < 5; i++) end = pages.get(end.to.pathname + end.to.search);
  if (end?.status === 200 && end.ids.size && !end.ids.has(id)) problems.push(`${to}#${id}: that page has no "${id}" (on ${page})`);
}
if (process.env.OUTSIDE) for (const url of outside) {
  const r = await ask(url, { method: "GET", signal: AbortSignal.timeout(15_000) });
  await r.body?.cancel?.().catch(() => {});
  // LinkedIn, Instagram and X turn robots away, which says nothing about the page.
  if ([0, 404, 410].includes(r.status) || r.status >= 500) problems.push(`${url} answered ${r.status || r.error}${who(url)}`);
  else if (r.status !== 200) notes.push(`${url} answered ${r.status}, so look at it yourself`);
}

const show = (title, list) => list.length && console.log(`\n${title}\n${[...new Set(list)].sort().map((l) => `  ${l}`).join("\n")}`);
show("Broken", problems);
show("Works, but through a redirect", notes);
console.log(`\n${pages.size} addresses on ${base}, ${outside.size} on other sites${process.env.OUTSIDE ? "" : " (not asked)"}, ${new Set(problems).size} broken.`);
process.exit(problems.length ? 1 : 0);
