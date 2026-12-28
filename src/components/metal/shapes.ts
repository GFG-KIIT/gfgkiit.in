import type { DomainSlug } from "@/lib/content";

/** A shape is two strands. t runs 0..1 along a strand, s is the strand (0 chrome, 1 glass). Returns x, y, z, thickness. */
export type Shape = (t: number, s: number, out: Float32Array) => void;

const TAU = Math.PI * 2;
const put = (o: Float32Array, x: number, y: number, z: number, r = 1) => {
  o[0] = x; o[1] = y; o[2] = z; o[3] = r;
};

/** Walks a polyline with rounded corners by arc length. */
function path(points: [number, number][]) {
  const seg: number[] = [0];
  for (let i = 1; i < points.length; i++) seg.push(seg[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const total = seg[seg.length - 1];
  return (t: number): [number, number] => {
    const d = Math.min(Math.max(t, 0), 1) * total;
    let i = 1;
    while (i < seg.length - 1 && seg[i] < d) i++;
    const f = (d - seg[i - 1]) / (seg[i] - seg[i - 1] || 1);
    return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * f, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * f];
  };
}

/** One half of the GeeksforGeeks mark as a single stroke, from the measured logo: an arc from the upper right, round, then the bar straight back across. */
const R = 0.86;
/** Half the distance between the two halves. They touch in the middle. */
const APART = 1.027;
const BAR = -0.061;
export const MARK_SIZE = { w: 2 * (APART + R + 0.181), h: 2 * (R + 0.181) };
const gPoints: [number, number][] = [];
for (let i = 0; i <= 90; i++) { const a = 0.742 + (i / 90) * (TAU - 0.742 - 0.071); gPoints.push([Math.cos(a) * R, Math.sin(a) * R]); }
for (let i = 1; i <= 26; i++) gPoints.push([R - (i / 26) * R * 2, BAR]);
/** Averaging a little of the path either side turns a corner into something you could bend out of pipe. */
const bent = (p: (t: number) => [number, number], reach: number, loop = false) => (t: number): [number, number] => {
  let x = 0; let y = 0;
  for (let k = -3; k <= 3; k++) { let q = t + (k * reach) / 3; if (loop) q -= Math.floor(q); const c = p(q); x += c[0]; y += c[1]; }
  return [x / 7, y / 7];
};
const gSmooth = bent(path(gPoints), 0.017);

/** Depth that hides the letters from every angle but one. */
const tangleZ = (t: number, s: number) => {
  const p = t * TAU;
  return (Math.sin(p * 1.5 + s * 2.4) * 0.95 + Math.sin(p * 2.5 + s * 1.1 + 0.6) * 0.5) * (s ? -1 : 1);
};

export const CAMERA_Z = 15;
/** How large the metal is drawn. The mark needs it to undo perspective exactly. */
export const view = { scale: 1 };
export const mark: Shape = (t, s, o) => {
  const [x, y] = gSmooth(t);
  const z = tangleZ(t, s);
  // Undo perspective so the outline is exact from the one right spot.
  const k = (CAMERA_Z - z * view.scale) / CAMERA_Z;
  const dir = s ? 1 : -1;
  put(o, (dir * (x + APART)) * k, y * k, z, 0.95);
};

/** A megaphone, and the grip under it. */
const horn = bent(path([[-0.2, 0.62], [1.15, 1.12], [1.15, -1.12], [-1.3, -0.3], [-1.3, 0.3], [-0.2, 0.62]]), 0.026, true);
const grip = bent(path([[-0.86, -0.42], [-0.66, -1.3], [-0.06, -1.3], [0, -0.62]]), 0.05);
/** Half of a circle cut along an S. The other half is this one turned round. */
const half = (() => {
  const p: [number, number][] = [];
  const arc = (x: number, y: number, r: number, from: number, to: number) => { for (let i = 0; i <= 30; i++) { const a = from + (i / 30) * (to - from); p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } };
  arc(0, 0, 1.24, Math.PI / 2, Math.PI * 1.5);
  arc(0, -0.62, 0.62, -Math.PI / 2, Math.PI / 2);
  arc(0, 0.62, 0.62, Math.PI * 1.5, Math.PI / 2);
  return bent(path(p), 0.02, true);
})();

const ring = (t: number, r: number): [number, number] => [Math.cos(t * TAU) * r, Math.sin(t * TAU) * r];

export const domainShapes: Record<DomainSlug, Shape> = {
  // Two pages, linked.
  web: (t, s, o) => { const [a, b] = ring(t, 0.95); if (s) put(o, a + 0.52, b, 0, 1.15); else put(o, a - 0.52, b * 0.24, b * 0.97, 1.15); },
  // One wave folding through the other: a neuron deciding.
  "ai-ml": (t, s, o) => { const p = ((t * 1.02 + s) / 2) * TAU; put(o, (Math.sin(p) + 2 * Math.sin(2 * p)) * 0.46, (Math.cos(p) - 2 * Math.cos(2 * p)) * 0.46, -Math.sin(3 * p) * 0.62, 1.05); },
  // Scallops, twice.
  "cloud-devops": (t, s, o) => { const p = t * TAU; const r = 1.02 + 0.3 * Math.abs(Math.sin(p * 2.5)); const k = s ? 0.62 : 1; put(o, Math.cos(p) * r * 1.22 * k, Math.sin(p) * r * 0.82 * k, s ? 0.5 : -0.2, 1); },
  // A shackle and the body it closes on.
  "cyber-security": (t, s, o) => { if (!s) { const p = Math.PI * t; const leg = 0.55; const x = Math.cos(p) * 0.62; put(o, x, 0.42 + Math.sin(p) * 0.78 - Math.max(0, Math.abs(x) - 0.5) * leg * 4, 0, 1.25); } else { const p = t * TAU + 0.8; const c = Math.cos(p); const d = Math.sin(p); const k = 1 / Math.pow(c ** 6 + d ** 6, 1 / 6); put(o, c * k * 0.95, d * k * 0.66 - 0.62, 0.1, 1.5); } },
  // A ladder you climb in circles.
  "competitive-programming": (t, s, o) => { const p = t * TAU * 3 + s * Math.PI; put(o, Math.cos(p) * 0.74, (t - 0.5) * 2.7, Math.sin(p) * 0.74, 0.86); },
  // A phone and the thumb on it.
  app: (t, s, o) => { const p = t * TAU + 0.7; const c = Math.cos(p); const d = Math.sin(p); if (!s) { const k = 1 / Math.pow(c ** 8 + d ** 8, 1 / 8); put(o, c * k * 0.72, d * k * 1.3, 0, 0.9); } else put(o, c * 0.27, d * 0.27 - 0.62, 0.42, 1.5); },
  // Loops of a level you keep replaying.
  game: (t, s, o) => { const p = t * TAU; const k = 1.75 / (1 + Math.sin(p) ** 2); put(o, Math.cos(p) * k * 0.86, Math.sin(p) * Math.cos(p) * k * 1.05 + (s ? 0.1 : -0.1), (s ? 0.42 : -0.42) * Math.cos(p * 2), 1.05); },
  // Links.
  blockchain: (t, s, o) => { const p = t * TAU; const c = Math.cos(p); const d = Math.sin(p); const a = c * 0.92; const b = d * 0.5; const off = s ? 0.6 : -0.6; const q = 0.62; const x = a * Math.cos(q) + off; const y = a * Math.sin(q) + off * 0.62; if (s) put(o, x, y + b * 0.2, b, 1.3); else put(o, x - b * Math.sin(q), y + b * Math.cos(q), 0, 1.3); },
  // Steps down to the metal.
  systems: (t, s, o) => { const w = Math.tanh(Math.sin((t * 2 + 0.25) * TAU) * 5); const x = (t - 0.5) * 3.1; if (s) put(o, w * 0.55, x * 0.86, 0.38, 0.95); else put(o, x, w * 0.55, -0.3, 0.95); },
  // One curve and its handle.
  "ui-ux": (t, s, o) => { if (!s) { const u = 1 - t; put(o, u ** 3 * -1.5 + 3 * u * u * t * 0.9 + 3 * u * t * t * -0.9 + t ** 3 * 1.5, u ** 3 * -0.95 + 3 * u * u * t * -1.3 + 3 * u * t * t * 1.3 + t ** 3 * 0.95, 0, 1.25); } else put(o, (t - 0.5) * 2.3, (t - 0.5) * -1.7, 0.45 * Math.sin(t * Math.PI), 0.62); },
  // Signal going out.
  broadcasting: (t, s, o) => { const p = (t - 0.5) * 2.1; const r = s ? 0.72 : 1.36; put(o, Math.cos(p) * r - 0.85, Math.sin(p) * r, Math.sin(p * 2) * 0.2 * (s ? 1 : -1), s ? 1.35 : 1.2); },
  // A heart, tapped twice.
  "social-media": (t, s, o) => { const p = t * TAU; const k = s ? 0.046 : 0.085; const x = 16 * Math.sin(p) ** 3 * k; const y = (13 * Math.cos(p) - 5 * Math.cos(2 * p) - 2 * Math.cos(3 * p) - Math.cos(4 * p)) * k; if (s) put(o, x * 0.95 - y * 0.3 + 0.12, y * 0.95 + x * 0.3 + 0.12, 0.5, 1.05); else put(o, x, y + 0.14, 0, 1.15); },
  // Two halves that only make a circle together.
  sponsorships: (t, s, o) => { const [x, y] = half(t); const k = s ? -1 : 1; put(o, (x - 0.24) * k, y * k, s ? 0.12 : -0.12, 1.05); },
  // Louder.
  marketing: (t, s, o) => { const [x, y] = s ? grip(t) : horn(t); put(o, x * 0.97 - y * 0.24, y * 0.97 + x * 0.24, s ? 0.1 : 0, s ? 1.2 : 1.1); },
  // One ring, and another that goes round checking on every part of it.
  administration: (t, s, o) => { const p = t * TAU; if (!s) put(o, Math.cos(p) * 1.12, Math.sin(p) * 1.12, 0, 1.15); else { const r = 1.12 + 0.36 * Math.cos(p * 6); put(o, Math.cos(p) * r, Math.sin(p) * r, 0.36 * Math.sin(p * 6), 0.6); } },
};

/** Shapes that belong to a page rather than a domain. */
export type PageShape = "mark" | "orbit" | "ticket" | "people" | "envelope" | "frames" | "steps" | "lost";
export type ShapeName = DomainSlug | PageShape;

const boxPath = (w: number, h: number, dx = 0, dy = 0) => bent(path([[dx, dy + h], [dx + w, dy + h], [dx + w, dy - h], [dx - w, dy - h], [dx - w, dy + h], [dx, dy + h]]), 0.03, true);
const turned = ([x, y]: [number, number], a: number): [number, number] => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

const envelope = boxPath(1.5, 0.98);
const flap = bent(path([[-1.44, 0.92], [0, -0.22], [1.44, 0.92]]), 0.05);
const frameA = boxPath(0.98, 0.76);
const frameB = boxPath(0.7, 0.94);
const ticketPath = bent(path([
  [0, 0.8], [0.62, 0.8], [0.68, 0.6], [0.84, 0.52], [1, 0.6], [1.06, 0.8], [1.6, 0.8], [1.6, -0.8], [1.06, -0.8], [1, -0.6], [0.84, -0.52], [0.68, -0.6], [0.62, -0.8], [-1.6, -0.8], [-1.6, 0.8], [0, 0.8],
]), 0.014, true);
const hook = (() => {
  const p: [number, number][] = [];
  for (let i = 0; i <= 50; i++) { const a = Math.PI * 1.02 - (i / 50) * Math.PI * 1.42; p.push([Math.cos(a) * 0.78, 0.62 + Math.sin(a) * 0.78]); }
  p.push([0.06, -0.3], [0, -0.78]);
  return bent(path(p), 0.05);
})();

export const pageShapes: Record<PageShape, Shape> = {
  mark,
  // Two rings that never quite agree.
  orbit: (t, s, o) => { const [a, b] = ring(t, s ? 0.82 : 1.3); if (s) put(o, a * 0.5, b, a * 0.87, 1.2); else put(o, a, b * 0.42, b * 0.9, 1.05); },
  // A ticket, and the stub you tear along.
  ticket: (t, s, o) => { if (!s) { const [x, y] = ticketPath(t); put(o, x, y, 0, 0.72); } else put(o, 0.84 + Math.sin(t * TAU * 3.5) * 0.13, 0.36 - t * 0.72, 0.16, 0.5); },
  // A head and a pair of shoulders.
  people: (t, s, o) => { if (s) { const a = Math.PI * (1.04 - t * 1.08); put(o, Math.cos(a) * 1.22, -1.12 + Math.sin(a) * 1.02, 0, 1.45); } else { const [a, b] = ring(t, 0.56); put(o, a, b + 0.84, 0.1, 1.3); } },
  envelope: (t, s, o) => { if (s) { const [x, y] = flap(t); put(o, x, y, 0.3, 0.92); } else { const [x, y] = envelope(t); put(o, x, y, 0, 1); } },
  // Two pictures, dropped on a table.
  frames: (t, s, o) => { if (s) { const [x, y] = turned(frameB(t), -0.2); put(o, x + 0.62, y - 0.18, 0.5, 0.86); } else { const [x, y] = turned(frameA(t), 0.14); put(o, x - 0.5, y + 0.14, 0, 0.98); } },
  steps: (t, s, o) => { if (s) { put(o, -1.3 + t * 2.5, -0.1 + t * t * 1.55, -0.35, 0.7 + t * 0.3); } else { const n = 4; const k = Math.min(t * n, n - 1e-6); const i = Math.floor(k); const f = k - i; const w = 0.68; put(o, -1.36 + (i + Math.min(1, f * 2)) * w, -1.05 + (i + Math.max(0, f * 2 - 1)) * 0.52, 0, 1); } },
  // Where the page should be.
  lost: (t, s, o) => { if (s) { const [a, b] = ring(t, 0.13); put(o, a, b - 1.34, 0.05, 1.1); } else { const [x, y] = hook(t); put(o, x, y, 0, 1.35); } },
};
export const shapes: Record<ShapeName, Shape> = { ...domainShapes, ...pageShapes };
/** Rough size of each shape, so it can be fitted to a box. */
export const sizeOf = (name: ShapeName) => (name === "mark" ? MARK_SIZE : name === "ticket" || name === "envelope" ? { w: 3.7, h: 2.7 } : name === "people" || name === "frames" ? { w: 3.4, h: 3.2 } : { w: 3.3, h: 3.3 });
