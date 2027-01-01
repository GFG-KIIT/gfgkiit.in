// Photographs the site's liquid metal for phones, from the same scene the desktop runs live. Needs a graphics card.
//   node scripts/stills.mjs            every shape, in both lights, into src/components/metal/stills
//   node scripts/stills.mjs mark web   only these
// Run it again after changing src/components/metal/scene.ts or shapes.ts.
import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import sharp from "sharp";
import ts from "typescript";

const root = new URL("..", import.meta.url).pathname, out = join(root, "src/components/metal/stills");
mkdirSync(out, { recursive: true });
/** The page asks for our own TypeScript, and gets it as plain modules. */
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (path === "/") return res.setHeader("content-type", "text/html").end(`<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","@/":"/src/"}}</script><body style="margin:0"></body>`);
  const file = [path, `${path}.ts`, `${path}.tsx`].map((p) => join(root, p)).find((p) => /\/(src|node_modules\/three)\//.test(p) && existsSync(p) && statSync(p).isFile());
  if (!file) return res.writeHead(404).end();
  const text = readFileSync(file, "utf8");
  res.setHeader("content-type", "text/javascript");
  res.end(extname(file).startsWith(".ts") ? ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, verbatimModuleSyntax: false } }).outputText : text);
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));

const b = await chromium.launch({ channel: "chromium", args: ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await b.newPage({ viewport: { width: 390, height: 780 } });
page.on("pageerror", (e) => console.error(e.message)); page.on("console", (m) => m.type() === "error" && console.error(m.text()));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.evaluate(async () => {
  const THREE = await import("three");
  const { buildMetal } = await import("/src/components/metal/scene.ts");
  const { shapes, sizeOf } = await import("/src/components/metal/shapes.ts");
  const { motion } = await import("@/lib/motion-store");
  const W = 390, H = 780, DPR = 4;
  document.documentElement.dataset.loaded = "1";
  const hero = document.createElement("div"), box = document.createElement("div"), next = document.createElement("div");
  hero.dataset.metalHero = ""; hero.style.cssText = `position:absolute;top:0;left:0;width:10px;height:${H * 3}px`;
  next.dataset.metal = "mark"; next.style.cssText = "position:absolute;top:-9999px;width:1px;height:1px";
  document.body.append(hero, box, next);
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  gl.setPixelRatio(DPR); gl.setSize(W, H); gl.setClearColor(0, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(27, W / H, 0.05, 120);
  const state = { scene, camera, gl, size: { width: W, height: H }, pointer: new THREE.Vector2() };
  const white = new THREE.MeshBasicMaterial({ color: "#fff" });
  const flat = document.createElement("canvas"), ctx = flat.getContext("2d", { willReadFrequently: true });
  window.names = Object.keys(shapes);
  let api;
  /** `turn`: 0 the tangle, 1 the mark. Returns a PNG as large as `room` times the shape's own box, with real transparency. */
  window.shoot = async (name, dark, room, turn, wide) => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const nat = sizeOf(name), w = wide, h = (w * nat.h) / nat.w;
    box.dataset.metal = turn === null ? name : "hero";
    box.style.cssText = `position:absolute;left:${(W - w) / 2}px;top:${(H - h) / 2}px;width:${w}px;height:${h}px`;
    api ??= buildMetal(state, { reduced: false, small: false });
    if (!window.awake) { await new Promise((r) => setTimeout(r, 900)); window.awake = true; }
    // Wind the hero to the asked angle: the scene reads it from where the hero stands.
    const eased = (v) => { let a = 0, z = 1; for (let i = 0; i < 40; i++) { const m = (a + z) / 2; if (m * m * (3 - 2 * m) < v) a = m; else z = m; } return a; };
    if (turn !== null) hero.style.top = `${-(0.02 + eased(turn) * 0.6) * H * 2}px`;
    await new Promise((r) => setTimeout(r, 320));
    for (let i = 0; i < 260; i++) api.update(i < 200 ? i * 0.05 : 7.854, 0.05, state);
    return snap(w, h, room, DPR);
  };
  /** What the camera sees now, cut to `room` times a box of `w` by `h` in the middle. */
  const snap = (w, h, room, DPR) => {
    const paint = () => gl.render(scene, camera);
    const cw = Math.round(w * room[0] * DPR), ch = Math.round(h * room[1] * DPR), x = Math.round((W * DPR - cw) / 2), y = Math.round((H * DPR - ch) / 2);
    flat.width = cw; flat.height = ch;
    const read = () => { paint(); ctx.clearRect(0, 0, cw, ch); ctx.drawImage(gl.domElement, x, y, cw, ch, 0, 0, cw, ch); return ctx.getImageData(0, 0, cw, ch); };
    const metal = [], paper = [];
    scene.traverse((o) => { if (o.isMesh) (o.receiveShadow ? paper : metal).push(o); });
    const full = read();
    // The outline alone.
    const env = scene.environment, tone = gl.toneMapping, was = metal.map((m) => m.material);
    paper.forEach((m) => { m.visible = false; }); metal.forEach((m) => { m.material = white; }); gl.toneMapping = THREE.NoToneMapping;
    const mask = read();
    metal.forEach((m, i) => { m.material = was[i]; }); paper.forEach((m) => { m.visible = true; }); gl.toneMapping = tone;
    // The floor with the metal's shadow on it, and without.
    const kinds = [...new Set(was)];
    kinds.forEach((m) => { m.colorWrite = false; m.depthWrite = false; m.wasT = m.transmission; if (m.transmission) m.transmission = 0; });
    const shaded = read();
    metal.forEach((m) => { m.castShadow = false; });
    const bare = read();
    metal.forEach((m) => { m.castShadow = true; }); kinds.forEach((m) => { m.colorWrite = true; m.depthWrite = true; if (m.wasT !== undefined) m.transmission = m.wasT; });
    scene.environment = env;
    const o = ctx.createImageData(cw, ch), F = full.data, M = mask.data, S = shaded.data, B = bare.data, D = o.data;
    for (let i = 0; i < D.length; i += 4) {
      const m = M[i + 3] / 255;
      const px = (i / 4) % cw, py = Math.floor(i / 4 / cw);
      const fade = Math.min(1, px / (cw * 0.12), (cw - px) / (cw * 0.12), (ch - py) / (ch * 0.12));
      const lit = B[i] + B[i + 1] + B[i + 2], s = (lit ? Math.max(0, 1 - (S[i] + S[i + 1] + S[i + 2]) / lit) : 0) * Math.max(0, fade);
      const a = m + (1 - m) * s;
      D[i + 3] = Math.round(a * 255);
      // Where the edge is half metal and half floor, take the floor back out.
      if (a > 0) for (let c = 0; c < 3; c++) D[i + c] = m > 0 ? Math.min(255, Math.max(0, ((F[i + c] - S[i + c] * (1 - m)) / m) * (m / a))) : 0;
    }
    ctx.putImageData(o, 0, 0);
    return flat.toDataURL("image/png");
  };
  // A film: the metal pours from one shape into the next, and turns. Each call to `frame` moves it on and takes one picture.
  const REST = 7.854, FINE = 2.6;
  const put = (el, name, [w, h]) => { el.dataset.metal = name; el.style.cssText = `position:absolute;left:${(W - w) / 2}px;top:${(H - h) / 2}px;width:${w}px;height:${h}px`; };
  const away = (el) => { el.style.top = "-9999px"; };
  const settle = (n, look) => { motion.pointer.x = look; for (let i = 0; i < n; i++) api.update(REST, 0.05, state); };
  let on = box, off = next;
  window.begin = async (name, dark, size, look = 0) => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    gl.setPixelRatio(FINE); put(on, name, size); away(off);
    api ??= buildMetal(state, { reduced: false, small: false });
    if (!window.awake) { await new Promise((r) => setTimeout(r, 900)); window.awake = true; }
    settle(260, look);
  };
  window.pour = (name, size) => { put(off, name, size); away(on); [on, off] = [off, on]; };
  window.frame = (size, room, { dt = 0, look = 0, still = false }) => {
    motion.pointer.x = look;
    if (still) settle(80, look); else for (let i = 0; i < 4; i++) api.update(REST, dt / 4, state);
    return snap(...size, room, FINE);
  };
  window.boxOf = (name, w) => { const n = sizeOf(name); return [w, (w * n.h) / n.w]; };
  window.floor = async (dark) => { await window.shoot("mark", dark, [1, 1], null, 200); scene.traverse((o) => { if (o.isMesh && !o.receiveShadow) o.visible = false; }); gl.render(scene, camera); const u = gl.domElement.toDataURL("image/png"); scene.traverse((o) => { if (o.isMesh) o.visible = true; }); return u; };
});
const bytes = (url) => Buffer.from(url.split(",")[1], "base64");
const only = process.argv.slice(2);
if (process.env.FLOOR) for (const dark of [0, 1]) await sharp(bytes(await page.evaluate((d) => window.floor(d), dark))).resize(390).png().toFile(join(process.env.FLOOR, `floor-${dark ? "dark" : "light"}.png`));
/** How much wider and taller than the shape's own box the picture is, so nothing is cut off. */
const ROOM = [1.12, 1.04];
let total = 0;
for (const name of (await page.evaluate(() => window.names)).filter((n) => !only.length || only.includes(n))) for (const dark of [0, 1]) {
  const png = bytes(await page.evaluate(([n, d, r]) => window.shoot(n, d, r, null, 280), [name, dark, ROOM]));
  const file = await sharp(png).resize({ width: 720 }).webp({ quality: 78, alphaQuality: 80, effort: 6 }).toBuffer();
  writeFileSync(join(out, `${name}-${dark ? "dark" : "light"}.webp`), file); total += file.length;
}
console.log(`stills ${Math.round(total / 1024)} kB`);
// The hero: the tangle turning until it is the mark. One file holding a picture per frame: how many, how long each is, then the pictures.
// HeroFilm.tsx reads it and its CSS knows that a frame is 1.08 by 1.4 times the slot.
const STEPS = 26, FRAME = 560;
if (!only.length || only.includes("hero")) for (const dark of [0, 1]) {
  const tone = dark ? "dark" : "light", frames = [];
  for (let i = 0; i < STEPS; i++) {
    const png = sharp(bytes(await page.evaluate(([d, t]) => window.shoot("mark", d, [1.08, 1.4], t, 290), [dark, i / (STEPS - 1)])));
    // The two you stop and look at are sharper than the ones that fly by.
    const rest = i === 0 || i === STEPS - 1;
    frames.push(await png.resize({ width: rest ? 760 : FRAME }).webp({ quality: rest ? 72 : 56, alphaQuality: 60, effort: 6 }).toBuffer());
  }
  const head = Buffer.alloc(4 + STEPS * 4);
  head.writeUInt32LE(STEPS, 0); frames.forEach((f, i) => head.writeUInt32LE(f.length, 4 + i * 4));
  const film = Buffer.concat([head, ...frames]);
  writeFileSync(join(out, `hero-${tone}.film`), film); writeFileSync(join(out, `hero-first-${tone}.webp`), frames[0]);
  console.log(`hero ${tone}: ${STEPS} frames, ${Math.round(film.length / 1024)} kB`);
}
// Films. How FilmReel.ts reads one: how many pictures, how long each is, then the pictures.
const pack = (frames) => { const head = Buffer.alloc(4 + frames.length * 4); head.writeUInt32LE(frames.length, 0); frames.forEach((f, i) => head.writeUInt32LE(f.length, 4 + i * 4)); return Buffer.concat([head, ...frames]); };
const squeeze = (url, width, quality) => sharp(bytes(url)).resize({ width }).webp({ quality, alphaQuality: 55, effort: 6 }).toBuffer();
/** The film's picture is this much larger than the still, all round: a pour needs the space. film.module.css knows it too. */
const WIDE = 1.34;
// Each page's shape: poured out of the mark, then turned from side to side by scrolling.
const POURED = 14, TURNED = 14;
const paged = ["mark", "orbit", "ticket", "people", "envelope", "frames", "steps", "lost"];
for (const name of paged.filter((n) => !only.length || only.includes(`film-${n}`))) for (const dark of [0, 1]) {
  const frames = [], room = ROOM.map((r) => r * WIDE), from = name === "mark" ? "orbit" : "mark";
  const size = await page.evaluate((n) => window.boxOf(n, 190), name);
  const take = async (o) => frames.push(await squeeze(await page.evaluate(([s, r, o]) => window.frame(s, r, o), [size, room, o]), 460, 52));
  await page.evaluate(([f, d, s]) => window.begin(f, d, s, -1), [from, dark, await page.evaluate((n) => window.boxOf(n, 190), from)]);
  await page.evaluate(([n, s]) => window.pour(n, s), [name, size]);
  for (let i = 0; i < POURED; i++) await take({ dt: 1.12 / POURED, look: -1 });
  for (let i = 0; i <= TURNED; i++) await take({ still: true, look: -1 + (2 * i) / TURNED });
  const film = pack(frames);
  writeFileSync(join(out, `film-${name}-${dark ? "dark" : "light"}.film`), film);
  console.log(`film ${name} ${dark ? "dark" : "light"}: ${frames.length} pictures, ${Math.round(film.length / 1024)} kB`);
}
// The wheel of domains: one file per pour, so a phone only ever holds the ones around the finger.
const PER = 10, SIDE = [170, 170];
const slugs = [...readFileSync(join(root, "src/content/domains.ts"), "utf8").matchAll(/slug: "([^"]+)"/g)].map((m) => m[1]);
if (!only.length || only.includes("wheel")) for (const dark of [0, 1]) {
  let sum = 0;
  await page.evaluate(([n, d, s]) => window.begin(n, d, s), [slugs[0], dark, SIDE]);
  const take = async (o, rest) => squeeze(await page.evaluate(([s, r, o]) => window.frame(s, r, o), [SIDE, [WIDE, WIDE], o]), rest ? 500 : 340, rest ? 66 : 48);
  for (let i = 0; i < slugs.length - 1; i++) {
    const frames = [await take({ still: true }, true)];
    await page.evaluate(([n, s]) => window.pour(n, s), [slugs[i + 1], SIDE]);
    for (let k = 1; k < PER; k++) frames.push(await take({ dt: 1.12 / PER }));
    if (i === slugs.length - 2) frames.push(await take({ still: true }, true));
    const film = pack(frames);
    writeFileSync(join(out, `wheel-${i}-${dark ? "dark" : "light"}.film`), film); sum += film.length;
  }
  console.log(`wheel ${dark ? "dark" : "light"}: ${Math.round(sum / 1024)} kB`);
}
// One rule per shape and light. A browser only fetches the ones a page uses, and a computer none.
const all = readdirSync(out).filter((f) => f.endsWith("-dark.webp") && !/^(hero|small)/.test(f)).map((f) => f.slice(0, -10));
writeFileSync(join(root, "src/components/metal/stills.css"), `/* Written by scripts/stills.mjs. The metal on phones: pictures that belong to the page, so they scroll with it. */
html[data-lite] [data-metal] { background: center / contain no-repeat; }
/* The film over the picture is measured from this box. Weightless, so a slot placed by its own page stays where it was put. */
:where(html[data-lite] [data-metal]) { position: relative; }
${all.map((n) => `html[data-lite] [data-metal="${n}"] { background-image: url("./stills/${n}-light.webp"); }\nhtml[data-lite][data-theme="dark"] [data-metal="${n}"] { background-image: url("./stills/${n}-dark.webp"); }`).join("\n")}
`);
writeFileSync(join(root, "src/components/metal/dark-stills.ts"), `// Written by scripts/stills.mjs.
import type { ShapeName } from "./shapes";
${all.map((n) => `import ${n.replace(/-(.)/g, (_, c) => c.toUpperCase())} from "./stills/${n}-dark.webp";`).join("\n")}

export const darkStills: Record<ShapeName, { src: string }> = {
${all.map((n) => `  "${n}": ${n.replace(/-(.)/g, (_, c) => c.toUpperCase())},`).join("\n")}
};
`);
// Beside the domain names a phone shows them small, so there they are small.
const pages = ["mark", "orbit", "ticket", "people", "envelope", "frames", "steps", "lost"], small = all.filter((n) => !pages.includes(n));
for (const n of small) for (const tone of ["dark", "light"]) await sharp(join(out, `${n}-${tone}.webp`)).resize({ width: 380 }).webp({ quality: 76, effort: 6 }).toFile(join(out, `small-${n}-${tone}.webp`));
const id = (n, tone) => `${n.replace(/-(.)/g, (_, c) => c.toUpperCase())}${tone}`;
writeFileSync(join(root, "src/components/metal/small.ts"), `// Written by scripts/stills.mjs. Each domain's shape, small, in both lights.
import type { DomainSlug } from "@/lib/content";
${small.flatMap((n) => ["dark", "light"].map((t) => `import ${id(n, t === "dark" ? "Dark" : "Light")} from "./stills/small-${n}-${t}.webp";`)).join("\n")}

export const smallStills: Record<DomainSlug, { dark: typeof webDark; light: typeof webDark }> = {
${small.map((n) => `  "${n}": { dark: ${id(n, "Dark")}, light: ${id(n, "Light")} },`).join("\n")}
};
`);
// Where the films are. Only addresses: a phone fetches a film when the metal in it comes near, and a computer never does.
const film = (f) => `new URL("./stills/${f}.film", import.meta.url).href`;
const both = (f) => `{ dark: ${film(`${f}-dark`)}, light: ${film(`${f}-light`)} }`;
writeFileSync(join(root, "src/components/metal/films.ts"), `// Written by scripts/stills.mjs.
import type { PageShape } from "./shapes";
type Film = { dark: string; light: string; /** Height over width. */ tall?: number };

/** How many pictures a pour takes, and after it how many the turn takes. */
export const POURED = ${POURED}, TURNED = ${TURNED};
export const pageFilms: Record<PageShape, Film> = {
${(await Promise.all(paged.map(async (n) => { const [w, h] = await page.evaluate((n) => window.boxOf(n, 100), n); return `  ${n}: ${both(`film-${n}`).slice(0, -2)}, tall: ${((h * ROOM[1]) / (w * ROOM[0])).toFixed(4)} },`; }))).join("\n")}
};
/** From each domain to the next, and from each year to the next: this many pictures. */
export const PER = ${PER};
export const wheelFilms: Film[] = [
${slugs.slice(1).map((_, i) => `  ${both(`wheel-${i}`)},`).join("\n")}
];
export const storyFilms: Film[] = [
${[0, 1, 2, 3, 4, 5, 6].map((i) => `  { dark: ${film(`story-${i}`)}, light: ${film(`story-${i}`)} },`).join("\n")}
];
export const heroFilm: Film = ${both("hero")};
`);
// The history figure, one picture a year. Its shapes and its filter come from the site itself: BASE, or localhost:3000.
if (!only.length || only.includes("story")) {
  const live = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await live.goto(process.env.BASE ?? "http://localhost:3000/");
  const svg = await live.evaluate(() => { const s = document.querySelector("#story-metal").closest("svg"); s.removeAttribute("style"); return s.outerHTML; });
  await page.setViewportSize({ width: 600, height: 650 });
  await page.evaluate((html) => { document.body.innerHTML = `<div style="width:600px;height:650px">${html}</div>`; const s = document.querySelector("svg"); s.style.cssText = "display:block;width:600px;height:600px;overflow:visible"; }, svg);
  const shot = await b.newPage({ viewport: { width: 600, height: 650 }, deviceScaleFactor: 1.35 });
  await shot.goto(page.url()); await shot.evaluate((html) => { document.body.innerHTML = html; document.body.style.background = "transparent"; }, await page.evaluate(() => document.body.innerHTML));
  const years = await page.evaluate(async () => Object.entries((await import("/src/components/home/story-figures.ts")).figures));
  for (const [year, drops] of years) {
    await shot.evaluate((d) => [...document.querySelectorAll("circle")].reverse().forEach((c, i) => ["cx", "cy", "r"].forEach((k, n) => c.setAttribute(k, d[i][n]))), drops);
    await shot.waitForTimeout(200);
    const file = await sharp(await shot.screenshot({ omitBackground: true })).webp({ quality: 74, alphaQuality: 80, effort: 6 }).toBuffer();
    writeFileSync(join(out, `story-${year.toLowerCase()}.webp`), file);
    console.log(`story ${year} ${Math.round(file.length / 1024)} kB`);
  }
  // And the drops running from each year's figure to the next: the same sums as StoryFigure.tsx does on a computer.
  const pour = (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2), clamp = (v) => Math.min(1, Math.max(0, v)), COUNT = years[0][1].length;
  for (let i = 0; i < years.length - 1; i++) {
    const frames = [], [a, b] = [years[i][1], years[i + 1][1]];
    for (let k = 0; k < PER + (i === years.length - 2 ? 1 : 0); k++) {
      const now = a.map((d, n) => { const e = pour(clamp((k / PER) * 1.45 - ((n * 13) % COUNT / COUNT) * 0.45)); return d.map((v, c) => v + (b[n][c] - v) * e); });
      await shot.evaluate((d) => new Promise((done) => { [...document.querySelectorAll("circle")].reverse().forEach((c, i) => ["cx", "cy", "r"].forEach((k, n) => c.setAttribute(k, d[i][n]))); requestAnimationFrame(() => requestAnimationFrame(done)); }), now);
      const rest = k % PER === 0;
      frames.push(await sharp(await shot.screenshot({ omitBackground: true })).resize({ width: rest ? 700 : 440 }).webp({ quality: rest ? 66 : 48, alphaQuality: 55, effort: 6 }).toBuffer());
    }
    const film = pack(frames); writeFileSync(join(out, `story-${i}.film`), film); console.log(`story film ${i}: ${Math.round(film.length / 1024)} kB`);
  }
}
await b.close(); server.close();
