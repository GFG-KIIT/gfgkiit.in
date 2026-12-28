// Measures text contrast against the cloth as it is actually drawn. BASE=... node scripts/contrast.mjs [light]
import { chromium } from "@playwright/test";
const base = process.env.BASE ?? "http://localhost:3000";
const b = await chromium.launch({ channel: "chromium", args: ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const routes = ["/", "/about", "/events", "/members", "/memories", "/memories/genesis-2k24", "/contact"];
const run = async (w, h, route) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce" });
  if (process.argv[2] === "light") await p.context().addCookies([{ name: "theme", value: "light", url: base }]);
  await p.addInitScript(() => sessionStorage.setItem("gfg:loaded", "1"));
  await p.goto(base + route);
  await p.waitForSelector("[data-stage=ready], html[data-lite]", { timeout: 15000, state: "attached" });
  const bad = new Map(); let n = 0;
  const screens = await p.evaluate(() => Math.ceil(document.documentElement.scrollHeight / innerHeight));
  for (let i = 0; i < screens; i += Math.max(0.9, screens / 14)) {
    const s = `${route} screen ${i.toFixed(1)}`;
    await p.evaluate((n) => scrollTo({ top: n * innerHeight, behavior: "instant" }), i);
    await p.waitForTimeout(500);
    const items = await p.evaluate(() => [...document.querySelectorAll("main :is(h1,h2,h3,h4,p,strong,time,label,button,a,dt,dd,li,span), footer :is(p,a)")].filter((e) => [...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())).map((e) => {
      const range = document.createRange(); range.selectNodeContents(e); const r = range.getBoundingClientRect(); const c = getComputedStyle(e);
      let o = 1; for (let k = e; k; k = k.parentElement) o *= Number(getComputedStyle(k).opacity);
      return { t: e.textContent.trim().slice(0, 34), x: r.x, y: r.y, w: r.width, h: r.height, color: c.color, big: parseFloat(c.fontSize) >= 24 || (parseFloat(c.fontSize) >= 18.6 && Number(c.fontWeight) >= 700), o };
    }).filter((r) => r.o > 0.9 && r.w > 4 && r.y > 74 && r.y + r.h < innerHeight - 4 && r.x >= 0 && r.x + r.w <= innerWidth));
    const tag = await p.addStyleTag({ content: "main *, footer * { color: transparent !important; text-decoration-color: transparent !important; } header { visibility: hidden !important; }" });
    await p.waitForTimeout(120);
    const shot = (await p.screenshot()).toString("base64");
    await tag.evaluate((e) => e.remove());
    const res = await p.evaluate(async ([src, list]) => {
      const img = new Image(); img.src = "data:image/png;base64," + src; await img.decode();
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
      const lum = (r, gg, bb) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(bb);
      const probe = document.createElement("canvas").getContext("2d");
      return list.map((i) => {
        probe.fillStyle = i.color; probe.fillRect(0, 0, 1, 1); const q = probe.getImageData(0, 0, 1, 1).data; const L = lum(q[0], q[1], q[2]);
        const d = g.getImageData(i.x, i.y, Math.max(1, i.w), Math.max(1, i.h)).data; const rs = [];
        for (let k = 0; k < d.length; k += 28) { const M = lum(d[k], d[k + 1], d[k + 2]); rs.push((Math.max(L, M) + 0.05) / (Math.min(L, M) + 0.05)); }
        rs.sort((a, b2) => a - b2);
        return { t: i.t, big: i.big, low: rs[Math.floor(rs.length * 0.1)], mid: rs[Math.floor(rs.length * 0.5)] };
      });
    }, [shot, items]);
    for (const r of res) { n++; if (r.low < (r.big ? 3 : 4.5)) bad.set(r.t, `${w} ${s} low ${r.low.toFixed(2)} mid ${r.mid.toFixed(2)} ${r.big ? "large" : "body "} ${r.t}`); }
  }
  await p.close();
  return { w, n, bad: [...bad.values()] };
};
// "low" is the contrast at the worst tenth of the pixels behind the text
const jobs = routes.flatMap((r) => [[1440, 900, r], [390, 844, r]]);
const all = [];
await Promise.all([0, 1, 2, 3].map(async (lane) => { for (let i = lane; i < jobs.length; i += 4) all.push(await run(...jobs[i])); }));
for (const r of all) if (r.bad.length) console.log(r.bad.join("\n"));
console.log(`${all.reduce((n, r) => n + r.n, 0)} pieces of text on ${routes.length} pages at two sizes, ${all.reduce((n, r) => n + r.bad.length, 0)} below AA`);
await b.close();
