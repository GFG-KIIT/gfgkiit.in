// How fast a page shows up on a phone: a slowed processor on a throttled 4G line, nothing cached. BASE=... node scripts/first.mjs [/ /events ...]
import { chromium } from "@playwright/test";
const base = process.env.BASE ?? "http://localhost:3000", slow = Number(process.env.SLOW ?? 4), times = Number(process.env.TIMES ?? 3);
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ["/", "/about", "/events", "/members", "/memories", "/contact", "/join"];
const b = await chromium.launch({ channel: "chromium", args: ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const middle = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
for (const r of routes) {
  const runs = [];
  for (let i = 0; i < times; i++) {
    const c = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2.625, hasTouch: true, isMobile: true });
    const p = await c.newPage(), cdp = await c.newCDPSession(p);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000 });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
    let bytes = 0, before = 0; cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; });
    await p.addInitScript(() => { window.P = { lcp: 0, cls: 0, tbt: 0 }; new PerformanceObserver((l) => l.getEntries().forEach((e) => { P.lcp = e.startTime; P.what = e.element?.className || e.element?.tagName; })).observe({ type: "largest-contentful-paint", buffered: true }); new PerformanceObserver((l) => l.getEntries().forEach((e) => { P.cls += e.value; })).observe({ type: "layout-shift", buffered: true }); new PerformanceObserver((l) => l.getEntries().forEach((e) => { P.tbt += Math.max(0, e.duration - 50); })).observe({ type: "longtask", buffered: true }); });
    await p.goto(base + r, { waitUntil: "load", timeout: 60000 }); before = bytes; await p.waitForTimeout(3500);
    runs.push({ ...(await p.evaluate(() => ({ ...P, fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime, load: performance.getEntriesByType("navigation")[0].loadEventEnd }))), kb: before / 1024 });
    await c.close();
  }
  const m = (k) => middle(runs.map((x) => x[k]));
  console.log(`${r}  first paint ${Math.round(m("fcp"))} ms, main thing visible ${Math.round(m("lcp"))} ms (${runs[0].what}), loaded ${Math.round(m("load"))} ms, frozen ${Math.round(m("tbt"))} ms, shift ${m("cls").toFixed(3)}, ${Math.round(m("kb"))} kB`);
}
await b.close();
