// node scripts/shot.mjs <route> <outDir> [scroll fractions, comma separated] [widths]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
const [, , route = "/lab/1", out = "shots", stops = "0,0.5,1", widths = "1440,768,390"] = process.argv;
const base = process.env.BASE ?? "http://localhost:3000";
mkdirSync(out, { recursive: true });
const heights = { 1440: 900, 768: 1024, 390: 844, 360: 740 };
const browser = await chromium.launch({
  channel: "chromium",
  args: ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"],
});
await Promise.all(
  widths.split(",").map(async (w) => {
    const width = Number(w);
    const page = await browser.newPage({
      viewport: { width, height: heights[width] ?? 900 },
      deviceScaleFactor: width < 800 ? 2 : 1,
      hasTouch: width < 800,
      reducedMotion: process.env.REDUCED ? "reduce" : "no-preference",
    });
    const errors = [];
    page.on("console", (m) => ["error", "warning"].includes(m.type()) && errors.push(m.text().slice(0, 400)));
    page.on("pageerror", (e) => errors.push(`PAGE ${e.message.slice(0, 400)}`));
    await page.goto(base + route, { waitUntil: "load" });
    await page.addStyleTag({ content: "nextjs-portal{display:none}" });
    await page.waitForSelector("[data-stage=ready], html[data-lite]", { timeout: 20000, state: "attached" }).catch(() => errors.push("stage never became ready"));
    await page.waitForTimeout(2200);
    for (const s of stops.split(",")) {
      // a fraction of the page, or "selector@screens" for a spot measured from an element's top
      await page.evaluate((f) => {
        const [sel, off = "0"] = f.split("@");
        const el = Number.isNaN(Number(f)) ? document.querySelector(sel) : null;
        const y = el ? el.getBoundingClientRect().top + scrollY + Number(off) * innerHeight : Number(f) * (document.documentElement.scrollHeight - innerHeight);
        window.scrollTo({ top: y, behavior: "instant" });
      }, s);
      await page.waitForTimeout(1800);
      await page.screenshot({ path: `${out}/${route.replaceAll("/", "_").slice(1) || "home"}-${w}-${s.replace(/[^\w.@-]/g, "")}.png` });
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 1000) requestAnimationFrame(f); else r(n); }; f(); }));
    console.log(route, w, `overflow=${wide}`, `fps=${fps}`, [...new Set(errors)].slice(0, 6));
    await page.close();
  }),
);
await browser.close();
