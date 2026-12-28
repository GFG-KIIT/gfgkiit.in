// Scrolls a page like a person at a computer and reports frame times. For phones there is scripts/phone.mjs. BASE=... node scripts/smooth.mjs [route] [cpu slowdown]
import { chromium } from "@playwright/test";
const base = process.env.BASE ?? "http://localhost:3000";
const [, , route = "/", slow = "1"] = process.argv;
const b = await chromium.launch({ channel: "chromium", args: ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const [w, h] of [[1440, 900]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: w < 800 ? 2 : 1, hasTouch: w < 800, isMobile: w < 800 });
  await p.addInitScript(() => sessionStorage.setItem("gfg:loaded", "1"));
  await p.goto(base + route);
  await p.waitForSelector("[data-stage=ready]", { timeout: 20000 });
  await p.waitForTimeout(800);
  await (await p.context().newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: Number(slow) });
  const rows = await p.evaluate(async () => {
    const total = document.documentElement.scrollHeight - innerHeight; const frames = []; let last = performance.now(); const t0 = last; const ms = Math.min(14000, total / 1.5);
    await new Promise((done) => { const f = (t) => { frames.push([scrollY / innerHeight, t - last]); last = t; const k = (t - t0) / ms; if (k >= 1) return done(); scrollTo({ top: k * total, behavior: "instant" }); requestAnimationFrame(f); }; requestAnimationFrame(f); });
    return frames.slice(2);
  });
  const d = rows.map((r) => r[1]).sort((a, c) => a - c);
  const worst = rows.filter((r) => r[1] > 50).map((r) => `${r[0].toFixed(1)}:${Math.round(r[1])}ms`);
  console.log(`${route} ${w} cpu/${slow}: median ${d[Math.floor(d.length / 2)].toFixed(0)} ms, 95th ${d[Math.floor(d.length * 0.95)].toFixed(0)} ms, ${rows.length} frames, over 50 ms at screen ${worst.slice(0, 10).join(" ") || "none"}`);
  await p.close();
}
await b.close();
