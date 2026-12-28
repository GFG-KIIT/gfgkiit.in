import { clamp, lerp, seeded, smooth } from "@/lib/motion-store";

/** How deep each pixel sits inside a shape, in px. Negative outside. */
export type Depth = Float32Array;

/** One pass of the Felzenszwalb distance transform along a row or column. */
function sweep(f: Float32Array, start: number, step: number, n: number, v: Int32Array, z: Float32Array, line: Float32Array) {
  for (let i = 0; i < n; i++) line[i] = f[start + i * step];
  let k = 0;
  v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (line[q] + q * q - line[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = (line[q] + q * q - line[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
    v[++k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    f[start + q * step] = (q - v[k]) ** 2 + line[v[k]];
  }
}
function toNearest(f: Float32Array, w: number, h: number) {
  const n = Math.max(w, h);
  const v = new Int32Array(n), z = new Float32Array(n + 1), line = new Float32Array(n);
  for (let x = 0; x < w; x++) sweep(f, x, w, h, v, z, line);
  for (let y = 0; y < h; y++) sweep(f, y * w, 1, w, v, z, line);
}
export function soften(f: Float32Array, w: number) {
  const out = new Float32Array(f.length);
  for (const step of [1, w]) {
    for (let i = 2 * step; i < f.length - 2 * step; i++) out[i] = (f[i - 2 * step] + 2 * f[i - step] + 3 * f[i] + 2 * f[i + step] + f[i + 2 * step]) / 9;
    f.set(out.subarray(2 * step, f.length - 2 * step), 2 * step);
  }
}

/** Draws a shape in solid colour and returns half the width of its strokes, in px. Metal rounds off over that distance. */
export type Draw = (c: CanvasRenderingContext2D, w: number, h: number) => number;

export function measure(w: number, h: number, draw: Draw): { depth: Depth; thick: number } {
  const canvas = new OffscreenCanvas(w, h);
  const c = canvas.getContext("2d", { willReadFrequently: true }) as unknown as CanvasRenderingContext2D;
  const thick = draw(c, w, h);
  const px = c.getImageData(0, 0, w, h).data;
  const inside = new Float32Array(w * h), outside = new Float32Array(w * h);
  for (let i = 0; i < inside.length; i++) {
    const on = px[i * 4 + 3] > 127;
    inside[i] = on ? 1e9 : 0;
    outside[i] = on ? 0 : 1e9;
  }
  toNearest(inside, w, h);
  toNearest(outside, w, h);
  for (let i = 0; i < inside.length; i++) inside[i] = Math.min(Math.sqrt(inside[i]), 400) - Math.min(Math.sqrt(outside[i]), 400);
  for (let i = 0; i < Math.max(1, Math.round(thick / 6)); i++) soften(inside, w);
  return { depth: inside, thick };
}

/** The old shape thins out while the new one fills in. What they share stays solid, and close edges run together. */
export function pour(from: Depth, to: Depth, t: number, thick: number, out: Depth) {
  const e = smooth(0, 1, t);
  const run = Math.sin(Math.PI * e) * thick * 1.6 + 1e-3;
  for (let i = 0; i < out.length; i++) {
    const a = from[i], b = to[i];
    const x = a - thick * 1.5 * e, y = b - thick * 1.5 * (1 - e);
    const k = Math.max(run - Math.abs(x - y), 0) / run;
    out[i] = Math.max(Math.max(x, y) + k * k * run * 0.25, Math.min(a, b));
  }
}

const LOOK = 128;
/** What polished metal shows for every way it can face. Looking up: a softbox. Level: a pale wall. Just below: the dark edge of the floor, then its glow. */
function studio(lx: number, ly: number) {
  const table = new Uint8Array(LOOK * LOOK);
  for (let j = 0; j < LOOK; j++) for (let i = 0; i < LOOK; i++) {
    const nx = (i / (LOOK - 1)) * 2 - 1, ny = (j / (LOOK - 1)) * 2 - 1;
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const side = 2 * nz * nx - lx * 0.8;
    const up = -2 * nz * ny + ly * 0.3 - side * 0.22 - side * side * 0.12;
    let v = lerp(0.62, 0.4, smooth(0, 0.9, up));
    v = lerp(v, 0.02, smooth(-0.08, -0.3, up));
    v = lerp(v, 0.7, smooth(-0.5, -0.95, up));
    const box = smooth(0.1, 0.24, up) * (1 - smooth(0.78, 0.92, up)) * (1 - smooth(0.55, 0.8, Math.abs(side + 0.15)));
    const strip = smooth(0.7, 0.78, side) * (1 - smooth(0.86, 0.94, side)) * smooth(-0.5, 0.1, up);
    table[j * LOOK + i] = 255 * Math.max(v * lerp(0.35, 1, smooth(0, 0.4, nz)), box, strip * 0.9);
  }
  return table;
}

export function paint(c: CanvasRenderingContext2D, image: ImageData, depth: Depth, thick: number, light: { x: number; y: number }) {
  const { width: w, height: h, data } = image;
  const look = studio(light.x, light.y);
  data.fill(0);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, d = depth[i];
    if (d <= -0.5) continue;
    const gx = depth[i + 1] - depth[i - 1], gy = depth[i + w] - depth[i - w];
    const tilt = (1 - clamp(d / thick)) / (Math.hypot(gx, gy) || 1);
    const v = look[Math.round((1 - gy * tilt) * 0.5 * (LOOK - 1)) * LOOK + Math.round((1 - gx * tilt) * 0.5 * (LOOK - 1))];
    const o = i * 4;
    data[o] = 6 + v * 0.965; data[o + 1] = 16 + v * 0.935; data[o + 2] = 11 + v * 0.95;
    data[o + 3] = 255 * clamp(d + 0.5);
  }
  c.putImageData(image, 0, 0);
}

/** Loose beads around a name. The same name always gets the same ones. */
export function beads(name: string, w: number, h: number): [x: number, y: number, r: number][] {
  let seed = 7;
  for (const ch of name.toLowerCase()) seed = Math.imul(seed ^ ch.codePointAt(0)!, 0x01000193);
  const next = seeded(seed);
  return Array.from({ length: 13 }, () => {
    const r = w * (0.005 + 0.024 * next() ** 3);
    return [lerp(w * 0.05, w * 0.95, next()), next() < 0.62 ? lerp(h * 0.06, h * 0.42, next()) : lerp(h * 0.9, h * 0.96, next()), r];
  });
}
