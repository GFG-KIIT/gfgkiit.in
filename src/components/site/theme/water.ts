/**
 * The dark arriving and leaving as water. The browser holds a picture of the page before and after; these cut the dark one into the shape of a wave, frame by frame.
 * One path holds the wave and the two rings that run ahead of it. The rings are holes in holes (evenodd). Every frame has the same number of curves, so the browser can fill in between.
 */
const POINTS = 48, STEPS = 44, TAU = Math.PI * 2;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const smooth = (from: number, to: number, n: number) => { const t = clamp((n - from) / (to - from)); return t * t * (3 - 2 * t); };

type Edge = { r: number; /** How far the edge swings, in pixels. */ sway: number; /** Where in its swing it is. */ turn: number; /** How much of the swing is thin fingers instead of soft waves. */ pull?: number };
/** One closed line around the centre: points on the wave, joined by curves that pass through every one of them. */
function loop(x: number, y: number, { r, sway, turn, pull = 0 }: Edge) {
  const at = Array.from({ length: POINTS }, (_, i) => {
    const a = (i / POINTS) * TAU;
    const soft = Math.sin(a * 3 + turn) * 0.5 + Math.sin(a * 5 - turn * 1.6) * 0.32 + Math.sin(a * 8 + turn * 2.2) * 0.18;
    const fingers = Math.max(0, Math.sin(a * 5 + turn * 1.3)) ** 2 * 1.6 - 0.4;
    // A small drop stays round.
    const d = Math.max(0, r + Math.min(sway, r * 0.3) * (soft * (1 - pull) + fingers * pull));
    return [x + Math.cos(a) * d, y + Math.sin(a) * d];
  });
  const p = (i: number) => at[(i + POINTS) % POINTS], n = (v: number) => v.toFixed(1);
  let out = `M${n(at[0][0])} ${n(at[0][1])}`;
  for (let i = 0; i < POINTS; i++) {
    const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    out += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (d[0] - b[0]) / 6)} ${n(c[1] - (d[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return `${out}Z`;
}
const cut = (x: number, y: number, edges: Edge[]) => `path(evenodd, "${edges.map((e) => loop(x, y, e)).join("")}")`;

/** `wave` says where the water is at a moment from 0 to 1. The rim is a thin band of metal along its edge. */
function run(x: number, y: number, rim: HTMLElement, dark: "new" | "old", duration: number, wave: (t: number, reach: number) => { edge: Edge; rings: [gap: number, width: number][]; shine: number }) {
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 70;
  const water: string[] = [], band: string[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const { edge, rings, shine } = wave(i / STEPS, reach);
    // A ring follows the wave it came from, a little behind in its swing.
    const outer = rings.flatMap(([gap, width], n) => [gap, gap + width].map((d): Edge => ({ r: edge.r + d, sway: edge.sway * (0.86 - n * 0.14), turn: edge.turn - 0.16 * (n + 1), pull: edge.pull })));
    water.push(cut(x, y, [edge, ...outer]));
    band.push(cut(x, y, [{ ...edge, r: Math.max(0, edge.r - shine) }, { ...edge, r: edge.r + (shine > 0 ? 1 : 0) }]));
  }
  const html = document.documentElement, timing = { duration, easing: "linear", fill: "both" } as const;
  html.animate({ clipPath: water }, { ...timing, pseudoElement: `::view-transition-${dark}(root)` });
  html.animate({ clipPath: band }, { ...timing, pseudoElement: "::view-transition-new(water-rim)" });
  // Emptied while it's too thin to see, or it would cover the page for one frame once the pictures are gone.
  setTimeout(() => { rim.style.background = "none"; }, duration * 0.93);
}

/** A drop lands on the button, and what it splashes covers the page. */
export const drown = (x: number, y: number, rim: HTMLElement) => run(x, y, rim, "new", 1250, (t, reach) => {
  // It swells, flattens as it hits, then goes.
  const drop = 26 * smooth(0, 0.1, t) - 12 * smooth(0.1, 0.17, t);
  const go = clamp((t - 0.14) / 0.86), far = go < 0.5 ? 2 * go * go : 1 - (2 - 2 * go) ** 2 / 2;
  const alive = Math.sin(Math.PI * clamp(go * 1.04)) ** 0.7;
  return {
    edge: { r: drop + reach * 1.06 * far, sway: 6 * smooth(0.05, 0.15, t) * (1 - go) + 44 * alive, turn: t * 7 },
    rings: [[(26 + reach * 0.075) * alive, 30 * alive], [(64 + reach * 0.16) * alive, 13 * alive]],
    shine: 15 * alive * (1 - smooth(0.8, 0.92, t)),
  };
});

/** The plug is pulled: slow at first, then all of it swirls into the button at once. */
export const drain = (x: number, y: number, rim: HTMLElement) => run(x, y, rim, "old", 1150, (t, reach) => {
  const left = 1 - t ** 2.1, alive = Math.sin(Math.PI * clamp(t * 0.98)) ** 0.8;
  return {
    edge: { r: reach * 1.04 * left * (1 - smooth(0.93, 1, t)), sway: (30 + reach * 0.09) * alive * Math.min(1, left * 2.2), turn: t * t * 13, pull: smooth(0.15, 0.7, t) },
    rings: [[(22 + reach * 0.06) * alive * left, 22 * alive * left], [(52 + reach * 0.13) * alive * left, 9 * alive * left]],
    shine: 14 * alive * (1 - smooth(0.82, 0.92, t)),
  };
});
