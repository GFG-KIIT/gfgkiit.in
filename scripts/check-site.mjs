// What screenshots miss, on every page. BASE=http://localhost:3100 node scripts/check-site.mjs
import { chromium } from "@playwright/test";
const base = process.env.BASE ?? "http://localhost:3000";
const routes = ["/", "/about", "/events", "/members", "/memories", "/memories/genesis-2k24", "/memories/gbm", "/memories/dev-e01", "/contact"];
const gpu = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"],  channel: "chromium", args: ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const noGl = await chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"],  channel: "chromium", args: ["--disable-gpu", "--disable-3d-apis"] });
const out = [];
const say = (ok, name, more = "") => out.push(`${ok ? "ok  " : "FAIL"} ${name} ${more}`);
async function open(browser, path, options = {}, first = false) {
  const context = await browser.newContext(options);
  const p = await context.newPage();
  if (!first) await p.addInitScript(() => { try { sessionStorage.setItem("gfg:loaded", "1"); } catch {} });
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push(e.message.slice(0, 160)));
  p.on("console", (m) => m.type() === "error" && p.errors.push(m.text().slice(0, 160)));
  p.on("response", (r) => r.status() >= 400 && p.errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await p.goto(base + path, { waitUntil: "load" });
  return p;
}
/** The live metal is up, or this is a phone, which has pictures of it. */
const ready = (p) => p.waitForSelector("[data-stage=ready], html[data-lite]", { timeout: 15000, state: "attached" }).then(() => true, () => false);
/** Scroll through the page so lazy images and scroll-tied parts all get their turn. */
const walk = (p) => p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.8) { scrollTo({ top: y, behavior: "instant" }); await new Promise((r) => setTimeout(r, 90)); } });
const facts = (p) => p.evaluate(() => ({
  over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  h1: [...document.querySelectorAll("h1")].filter((e) => e.getClientRects().length).length,
  broken: [...document.images].filter((i) => i.getClientRects().length && i.complete && !i.naturalWidth).map((i) => i.src).slice(0, 3),
  noAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).length,
  tiny: [...document.querySelectorAll("a, button, input, select, textarea")].filter((e) => { const r = e.getBoundingClientRect(); return e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.closest("[aria-hidden=true]") && getComputedStyle(e).display !== "inline" && (r.height < 40 || r.width < 24) && r.left > -100 && getComputedStyle(e).opacity !== "0" && r.width > 2 && getComputedStyle(e, "::after").position !== "absolute"; }).map((e) => (e.textContent || e.name || "").trim().slice(0, 24)).slice(0, 4),
  title: document.title,
}));

const jobs = [];
for (const [w, extra] of [[1440, {}], [360, { hasTouch: true, isMobile: true, reducedMotion: "reduce" }]])
  jobs.push([`pages at ${w}`, async () => {
    for (const r of routes) {
      const p = await open(gpu, r, { viewport: { width: w, height: w > 800 ? 900 : 740 }, ...extra });
      const up = await ready(p);
      await walk(p);
      const f = await facts(p);
      say(up && f.over <= 0 && f.h1 === 1 && !f.broken.length && !f.noAlt && !p.errors.length, `${w} ${r}`, `${f.title} ${JSON.stringify({ up, ...f, title: undefined })} ${[...new Set(p.errors)].join(" | ")}`);
      if (f.tiny.length) say(w > 800, `${w} ${r} small targets`, f.tiny.join(", "));
      await p.context().close();
    }
  }]);
jobs.push(["phones stay light", async () => {
  for (const r of ["/", "/about", "/events", "/members"]) {
    const context = await gpu.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await context.newPage(), scripts = [];
    p.on("response", async (x) => { if (x.url().endsWith(".js")) scripts.push(await x.text().catch(() => "")); });
    await p.goto(base + r, { waitUntil: "networkidle" });
    await p.evaluate(() => { window.pulled = 0; const real = window.scrollTo; window.scrollTo = (...a) => { window.pulled += 1; real.apply(window, a); }; });
    for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 700); await p.waitForTimeout(80); }
    const s = await p.evaluate(() => ({ pulled: window.pulled, stage: document.querySelectorAll("[data-stage] canvas").length, bare: [...document.querySelectorAll("[data-metal]:not([data-metal=hero])")].filter((e) => e.getClientRects().length && getComputedStyle(e).backgroundImage === "none" && !e.querySelector("[data-on] canvas")).length, films: document.querySelectorAll("[data-on] canvas").length }));
    const heavy = [["three.js", "WebGLRenderer"], ["Lenis", "lenis-smooth"], ["GSAP", "GreenSock"]].filter(([, sign]) => scripts.some((t) => t.includes(sign))).map(([name]) => name);
    say(!heavy.length && !s.pulled && !s.stage && !s.bare && s.films, `phone ${r} plays the metal on film, with no 3D or scroll library`, `${heavy.join()} ${JSON.stringify(s)}`);
    await context.close();
  }
}]);
jobs.push(["no canvas", async () => {
  for (const r of routes) {
    const p = await open(noGl, r, { viewport: { width: 390, height: 844 } });
    await p.waitForTimeout(500);
    const f = await facts(p);
    const text = await p.evaluate(() => document.querySelector("main").innerText.length);
    say(f.over <= 0 && f.h1 === 1 && text > 200, `no WebGL ${r}`, `${text} characters`);
    await p.context().close();
  }
}]);
jobs.push(["no script", async () => {
  for (const r of routes) {
    const p = await open(noGl, r, { viewport: { width: 1200, height: 800 }, javaScriptEnabled: false });
    const n = await p.locator("main").innerText().then((t) => t.length);
    const seen = await p.locator("h1").first().isVisible();
    say(n > 200 && seen, `no JavaScript ${r}`, `${n} characters`);
    await p.context().close();
  }
}]);
jobs.push(["moving around", async () => {
  const p = await open(gpu, "/", { viewport: { width: 1440, height: 900 } });
  await ready(p);
  for (const [name, path] of [["About", "/about"], ["Events", "/events"], ["Members", "/members"], ["Memories", "/memories"], ["Contact", "/contact"], ["Home", "/"], ["Events", "/events"]]) {
    await p.locator("header nav").first().getByRole("link", { name, exact: true }).click();
    await p.waitForURL(base + path);
    await p.waitForTimeout(900);
    const s = await p.evaluate(() => ({ canvases: document.querySelectorAll("[data-stage] canvas").length, y: scrollY, lit: document.querySelector("header [aria-current=page]")?.textContent, slot: [...document.querySelectorAll("[data-metal]")].filter((e) => e.getClientRects().length).length }));
    say(s.canvases === 1 && s.y === 0 && s.lit === name, `go to ${path}`, JSON.stringify(s));
  }
  say(!p.errors.length, "no errors while moving around", p.errors.join(" | "));
}]);
jobs.push(["keyboard", async () => {
  for (const r of routes) {
    const p = await open(gpu, r, { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    await ready(p);
    const bad = []; let n = 0; let last = "";
    for (; n < 90; n++) {
      await p.keyboard.press("Tab");
      const f = await p.evaluate(() => { const e = document.activeElement; if (e === document.body) return null; const s = getComputedStyle(e); const r = e.getBoundingClientRect(); const lines = (q, pseudo) => { const c = getComputedStyle(q, pseudo); return c.outlineStyle !== "none" && parseFloat(c.outlineWidth) >= 2; }; const near = [e, e.parentElement, e.closest("label, li, article, figure, [data-pool]")].filter(Boolean); return { t: `${e.tagName} ${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 24)}`, ring: near.some((q) => lines(q) || lines(q, "::after")) || Boolean(e.closest("[data-pool]")) || s.boxShadow !== "none", seen: r.width > 0 && r.bottom > 0 && r.top < innerHeight }; });
      if (!f || f.t.startsWith("NEXTJS-PORTAL")) break; // the end of the page, or the dev server's own badge after it
      if (!f.ring) bad.push(`no ring: ${f.t}`);
      last = f.t;
    }
    say(!bad.length, `keyboard ${r}`, `${n} stops, last ${last} ${bad.slice(0, 4).join(", ")}`);
    await p.context().close();
  }
}]);
jobs.push(["loader", async () => {
  const p = await open(gpu, "/", { viewport: { width: 1440, height: 900 } }, true);
  const t = Date.now();
  const done = await p.waitForFunction(() => document.documentElement.dataset.loaded === "1", null, { timeout: 6000 }).then(() => true, () => false);
  say(done, "loader hands over", `${Date.now() - t} ms after load`);
  await p.waitForTimeout(1500);
  say((await p.locator("canvas:not([data-metal] canvas)").count()) <= 1 && (await p.locator("[data-stage] canvas").count()) === 1, "loader gives its canvas back");
}]);
await Promise.all(jobs.map(([name, run]) => run().catch((e) => say(false, name, e.message.split("\n")[0]))));
console.log(out.sort().join("\n"));
process.exit(out.some((l) => l.startsWith("FAIL")) ? 1 : 0);
