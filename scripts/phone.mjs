// How a page scrolls on a phone. Real touch flicks, a slowed processor, and Chrome's own trace of what every frame cost.
//   BASE=https://new.gfgkiit.in node scripts/phone.mjs [/ /events ...]     SLOW=6 is the default slowdown, JSON=1 prints numbers only
// The page "plain" is a bare one, to compare with: the least work scrolling can be.
// script/style/layout/paint: main-thread milliseconds for each second of scrolling. jump: the page moved without a finger, in px.
import { chromium } from "@playwright/test";
const base = process.env.BASE ?? "http://localhost:3000";
const slow = Number(process.env.SLOW ?? 6);
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ["/", "/about", "/events", "/members", "/memories", "/contact", "/join"];
const args = process.env.SOFT ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"];
const b = await chromium.launch({ channel: "chromium", args });

/** One thumb flick: 560 px in about a quarter of a second, then the thumb goes back down. */
async function flick(cdp) {
  const touch = (type, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 372, y, id: 1 }] });
  await touch("touchStart", 720);
  for (let k = 1; k <= 16; k++) { await touch("touchMove", 720 - k * 35); await new Promise((r) => setTimeout(r, 14)); }
  await touch("touchEnd");
  await new Promise((r) => setTimeout(r, 90));
}

async function run(route) {
  const context = await b.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2.625, hasTouch: true, isMobile: true, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36" });
  const p = await context.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
  const cdp = await context.newCDPSession(p);
  await p.addInitScript(() => {
    window.__long = []; window.__shift = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push([e.startTime, e.duration]))).observe({ type: "longtask", buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => { window.__shift += e.value; })).observe({ type: "layout-shift", buffered: true });
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
  await cdp.send("Network.enable");
  let bytes = 0; cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; });
  if (route === "plain") {
    // The limit: black text on white and nothing else. No page can scroll with less work than this one.
    await p.route("**/plain", (x) => x.fulfill({ contentType: "text/html", body: `<!doctype html><meta name="viewport" content="width=device-width"><main>${"<h2>Plain</h2><p>Nothing but words, as many as it takes to fill a page like ours from top to bottom.</p>".repeat(145)}</main>` }));
    await p.goto(`${base}/plain`);
  } else {
    // BARE=1: the very same page with every script taken out. What is left is the browser's own work for this design.
    if (process.env.BARE) await p.route((u) => u.pathname === route, async (x) => { const r = await x.fetch(); await x.fulfill({ response: r, body: (await r.text()).replace(/<script[\s\S]*?<\/script>/g, "").replace("<html ", '<html data-lite="" ') }); });
    await p.goto(base + route, { waitUntil: "load" });
  }
  // CSS="..." tries a change without building it. FROM=12000 TO=18000 looks at one stretch only.
  if (process.env.CSS) await p.addStyleTag({ content: process.env.CSS });
  await p.waitForTimeout(6000);
  if (process.env.FROM) { await p.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), Number(process.env.FROM)); await p.waitForTimeout(1500); }
  const load = await p.evaluate(() => ({ block: Math.round(window.__long.reduce((s, [, d]) => s + Math.max(0, d - 50), 0)), shift: +window.__shift.toFixed(3), tall: document.documentElement.scrollHeight }));
  // Where every section starts, watched on every frame. It should never change while someone is scrolling.
  await p.evaluate(() => {
    const held = (e) => { for (let n = e; n; n = n.parentElement) if (getComputedStyle(n).position === "sticky") return true; };
    const parts = [...document.querySelectorAll("main > *, main section, main h2")].filter((e) => !held(e));
    const where = () => parts.map((e) => { let y = 0; for (let n = e; n; n = n.offsetParent) y += n.offsetTop; return y; });
    window.__long = []; window.__jump = []; window.__shift = 0; window.__calls = 0;
    const real = window.scrollTo; window.scrollTo = (...a) => { window.__calls += 1; return real.apply(window, a); };
    window.__first = where(); window.__where = where; window.__parts = parts;
  });
  const events = []; cdp.on("Tracing.dataCollected", (d) => events.push(...d.value));
  await cdp.send("Tracing.start", { transferMode: "ReportEvents", traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame", "cc,benchmark", "blink.user_timing", "toplevel"], recordMode: "recordAsMuchAsPossible" } });
  const spots = []; await p.evaluate(() => performance.mark("thumb-down")); const t0 = Date.now(); let y = -9, stuck = 0;
  for (let i = 0; i < 60 && stuck < 2 && !(process.env.TO && (spots.at(-1)?.[1] ?? 0) > Number(process.env.TO)); i++) {
    await flick(cdp);
    const now = await p.evaluate(() => scrollY); spots.push([(Date.now() - t0) / 1000, Math.round(now)]); stuck = Math.abs(now - y) < 2 ? stuck + 1 : 0; y = now;
  }
  await p.evaluate(() => performance.mark("thumb-up"));
  const seconds = (Date.now() - t0) / 1000, reached = y;
  const done = new Promise((r) => cdp.once("Tracing.tracingComplete", r)); await cdp.send("Tracing.end"); await done;
  const after = await p.evaluate(() => { const now = window.__where(); let worst = 0, who = ""; now.forEach((v, i) => { const d = Math.abs(v - window.__first[i]); if (d > worst) { worst = d; who = (window.__parts[i].id || window.__parts[i].textContent || "").slice(0, 24); } }); return { moved: Math.round(worst), who, shift: +window.__shift.toFixed(3), calls: window.__calls, long: window.__long.length, longest: Math.round(Math.max(0, ...window.__long.map((l) => l[1]))), nodes: document.querySelectorAll("*").length }; });
  // Only what happens between the first touch and the last. Switching the recorder off costs a frame or two of its own.
  const stamp = (n) => events.find((e) => e.name === n && e.ts)?.ts, from = stamp("thumb-down"), to = stamp("thumb-up");
  if (!from || !to) throw new Error("the trace has no beginning or end");
  const between = events.filter((e) => e.ph === "M" || (e.ts >= from && e.ts <= to)); events.length = 0; for (const e of between) events.push(e);
  // Several processes have a main thread. Ours is the one that looks up what a finger is on.
  const commits = {}; for (const e of events) if (e.name === "HitTest") commits[`${e.pid}:${e.tid}`] = (commits[`${e.pid}:${e.tid}`] ?? 0) + 1;
  const [pid, tid] = (Object.entries(commits).sort((a, c) => c[1] - a[1])[0]?.[0] ?? "").split(":").map(Number);
  if (!pid) throw new Error("no main thread in the trace");
  const main = { pid, tid };
  const on = (names) => events.filter((e) => e.ph === "X" && names.includes(e.name) && (!main || e.tid === main.tid && e.pid === main.pid)).reduce((s, e) => s + (e.dur ?? 0), 0) / 1000 / seconds;
  const count = (n) => events.filter((e) => e.name === n && (!main || e.pid === main.pid)).length;
  const frames = events.filter((e) => e.name === "PipelineReporter" && e.ph === "b" && (!main || e.pid === main.pid)).map((e) => e.args?.chrome_frame_reporter ?? e.args?.frame_reporter ?? {});
  const dropped = frames.filter((f) => /DROPPED/.test(f.state)).length;
  if (process.env.TOP) {
    // Time each kind of work took by itself, without what ran inside it.
    const own = {}; const stack = [];
    for (const e of events.filter((x) => x.ph === "X" && main && x.tid === main.tid && x.pid === main.pid).sort((a, c) => a.ts - c.ts || (c.dur ?? 0) - (a.dur ?? 0))) {
      while (stack.length && e.ts >= stack.at(-1).ts + (stack.at(-1).dur ?? 0)) stack.pop();
      const d = (e.dur ?? 0) / 1000 / seconds; own[e.name] = (own[e.name] ?? 0) + d;
      if (stack.length) own[stack.at(-1).name] -= d; stack.push(e);
    }
    console.log(Object.entries(own).sort((a, c) => c[1] - a[1]).slice(0, 16).map(([k, v]) => `  ${v.toFixed(1)} ms/s ${k}`).join("\n"));
    const calls = {}; events.filter((e) => e.name === "FunctionCall" && e.args?.data?.url).forEach((e) => { const k = `${e.args.data.functionName} ${e.args.data.url.slice(-24)}:${e.args.data.lineNumber}:${e.args.data.columnNumber}`; calls[k] = [(calls[k]?.[0] ?? 0) + 1, (calls[k]?.[1] ?? 0) + (e.dur ?? 0) / 1000]; });
    console.log(Object.entries(calls).sort((a, c) => c[1][1] - a[1][1]).slice(0, 8).map(([k, v]) => `  ${v[0]}x ${v[1].toFixed(1)}ms ${k}`).join("\n"));
    const drops = events.filter((e) => e.name === "PipelineReporter" && e.ph === "b" && e.pid === main?.pid && /DROPPED/.test((e.args?.chrome_frame_reporter ?? e.args?.frame_reporter ?? {}).state) && (e.args?.chrome_frame_reporter ?? e.args?.frame_reporter).affects_smoothness);
    const first = from, at = {};
    for (const e of drops) { const t = (e.ts - first) / 1e6, s = spots.find((x) => x[0] >= t)?.[1] ?? reached; at[s] = (at[s] ?? 0) + 1; }
    console.log("  frames lost near:", JSON.stringify(at));
    // What was going on in the 40 ms before each lost frame.
    if (process.env.WHY) for (const e of drops) { const near = events.filter((x) => x.ph === "X" && x.dur > 4000 && x.ts < e.ts + 17000 && x.ts + x.dur > e.ts - 25000).sort((a, c) => c.dur - a.dur).slice(0, 7).map((x) => `${x.name}${x.tid === main.tid ? "*" : ""} ${(x.dur / 1000).toFixed(0)}`); const f = e.args?.chrome_frame_reporter ?? e.args?.frame_reporter; console.log(`  lost at ${((e.ts - first) / 1e6).toFixed(3)}s ${f.scroll_state ?? ""} ${f.reason ?? ""}: ${near.join(", ")}`); }
    // Which stretch of the page costs what: main-thread milliseconds, and how many times it was painted again.
    const cost = {}; for (const e of events) if (e.ph === "X" && main && e.tid === main.tid && e.pid === main.pid && /^(Layerize|Paint|PrePaint|UpdateLayoutTree|FunctionCall|Commit)$/.test(e.name) && e.ts > first) { const t = (e.ts - first) / 1e6, k = Math.round((spots.find((x) => x[0] >= t)?.[1] ?? reached) / 1000); cost[k] ??= {}; cost[k][e.name] = (cost[k][e.name] ?? 0) + e.dur / 1000; }
    for (const [k, v] of Object.entries(cost)) console.log(`  at ${k}000 px:`, Object.entries(v).map(([n, d]) => `${n} ${d.toFixed(0)}`).join(", "));
    console.log("  slowest on the graphics side:", events.filter((e) => /GPUTask|RasterTask/.test(e.name) && e.dur > 12000 && e.ts > first).map((e) => { const t = (e.ts - first) / 1e6; return `${e.name} ${(e.dur / 1000).toFixed(0)}ms at ${spots.find((x) => x[0] >= t)?.[1] ?? "end"}`; }).join(", "));
    const raster = events.filter((e) => /RasterTask|ImageDecodeTask|Decode Image|GPUTask/.test(e.name) && e.ph === "X").reduce((o, e) => { o[e.name] = [(o[e.name]?.[0] ?? 0) + 1, (o[e.name]?.[1] ?? 0) + e.dur / 1000, Math.max(o[e.name]?.[2] ?? 0, e.dur / 1000)]; return o; }, {});
    console.log("  off the main thread:", Object.entries(raster).map(([k, v]) => `${k} ${v[0]}x ${v[1].toFixed(0)}ms worst ${v[2].toFixed(1)}`).join(", "));
  }
  const out = { route, reached: Math.round(reached), seconds: +seconds.toFixed(1), script: on(["FunctionCall", "EvaluateScript", "FireAnimationFrame", "TimerFire"]), style: on(["UpdateLayoutTree"]), layout: on(["Layout"]), paint: on(["Paint", "PrePaint", "Layerize", "Commit"]), busy: on(["ThreadControllerImpl::RunTask"]), frames: frames.length, dropped, rolling: frames.filter((f) => f.scroll_state && f.scroll_state !== "SCROLL_NONE").length, moving: frames.filter((f) => /DROPPED/.test(f.state) && f.affects_smoothness && f.scroll_state && f.scroll_state !== "SCROLL_NONE").length, janky: frames.filter((f) => f.affects_smoothness && /DROPPED/.test(f.state)).length, raf: count("FireAnimationFrame"), layouts: count("Layout"), paints: count("Paint"), ...after, load, kb: Math.round(bytes / 1024), errors };
  for (const k of ["script", "style", "layout", "paint", "busy"]) out[k] = Math.round(out[k] * 10) / 10;
  await context.close();
  return out;
}
let bad = false;
for (const r of routes) {
  const o = await run(r); bad ||= o.moved > 1 || o.errors.length > 0;
  if (process.env.JSON) console.log(JSON.stringify(o));
  else console.log(`${o.route}  cpu/${slow}  ${o.seconds}s, reached ${o.reached} px\n  per second of scrolling: script ${o.script} ms, style ${o.style}, layout ${o.layout}, paint ${o.paint}, main thread busy ${o.busy} (${(o.busy / 60).toFixed(1)} ms of the 16.7 each frame has)\n  frames ${o.frames}, dropped ${o.dropped}, lost while the page moved ${o.moving} of ${o.rolling}, lost at any visible moment ${o.janky}, script frames ${o.raf}, layouts ${o.layouts}, paints ${o.paints}, long tasks ${o.long} (worst ${o.longest} ms)\n  sections moved ${o.moved} px ${o.who}, shift ${o.shift}, scrollTo calls ${o.calls}\n  loading: blocked ${o.load.block} ms, shift ${o.load.shift}, page ${o.load.tall} px, ${o.kb} kB ${o.errors.join(" | ")}`);
}
await b.close();
process.exitCode = bad ? 1 : 0;
