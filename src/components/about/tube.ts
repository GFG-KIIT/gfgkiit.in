/** Paints a stream of polished metal into pixels: a round tube whose centre and thickness change along its length. */

const step = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

/** Brightness of the studio in direction (bx right, measured from the softbox; y up): pale floor, dark horizon, one softbox with a bar across it, strip lights either side. */
function studio(bx: number, y: number) {
  let v = y < 0 ? 0.1 + 0.72 * step(0.02, 0.6, -y) - 0.1 * step(0.7, 1, -y) : 0.1 + 0.42 * step(0.04, 0.8, y);
  const bar = 1 - 0.75 * step(0.075, 0.035, Math.abs(bx + 0.02));
  v += 1.05 * bar * step(0.3, 0.42, y) * (1 - 0.35 * step(0.8, 1, y)) * step(-0.78, -0.62, bx) * step(0.5, 0.34, bx);
  v += 0.7 * step(0.62, 0.7, bx) * step(0.86, 0.78, bx) * step(-0.5, -0.2, y);
  v += 0.45 * step(-0.6, -0.92, bx) * step(0.35, 0.05, Math.abs(y));
  return Math.min(v, 1);
}

/** The studio, looked up instead of worked out: a frame touches a hundred thousand pixels. */
const N = 256;
let room: Float32Array | undefined;
const build = () => Float32Array.from({ length: N * N }, (_, i) => studio(((i % N) / (N - 1)) * 3 - 1.5, (Math.floor(i / N) / (N - 1)) * 2 - 1));

export type Bead = { at: number; across: number; r: number };

/** `length` and `width` are in device pixels. When `down` is true the stream runs down the page instead of across it. */
export function* tube(ctx: CanvasRenderingContext2D, beads: Bead[], thread: number, light: number, down: boolean) {
  room ??= build();
  const { width: W, height: H } = ctx.canvas;
  const length = down ? H : W;
  const image = ctx.createImageData(W, H);
  const px = image.data;
  const r = new Float32Array(length + 2);
  const c = new Float32Array(length + 2);
  for (let p = 0; p < length + 2; p++) {
    let sum = 0;
    for (const b of beads) if (b.r > 0.01) sum += b.r * Math.exp(-((Math.abs(p - b.at) / (b.r * 1.12 + thread * 3)) ** 2.5));
    r[p] = thread * (1 + 0.22 * Math.sin(p / (thread * 19))) + sum;
    let i = 0;
    while (i < beads.length - 1 && beads[i + 1].at < p) i++;
    const a = beads[i];
    const b = beads[Math.min(i + 1, beads.length - 1)];
    c[p] = a.across + (b.across - a.across) * step(a.at, Math.max(b.at, a.at + 1), p);
  }
  for (let p = 0; p < length; p++) {
    if (p % 24 === 23) yield;
    const R = r[p];
    const dr = r[p + 1] - R;
    const dc = c[p + 1] - c[p];
    const slope = Math.sqrt(1 + dc * dc);
    for (let q = Math.max(0, Math.floor(c[p] - R - 1)), end = Math.min((down ? W : H) - 1, Math.ceil(c[p] + R + 1)); q <= end; q++) {
      const v = q - c[p];
      const alpha = Math.min(Math.max((R - Math.abs(v)) / slope + 0.5, 0), 1);
      if (!alpha) continue;
      const z = Math.sqrt(Math.max(R * R - v * v, 0));
      const along = -(R * dr + v * dc);
      const n = Math.sqrt(along * along + v * v + z * z) || 1;
      const nz = z / n;
      const nx = (down ? v : along) / n;
      const ny = -(down ? along : v) / n;
      const s = room[Math.round((nz * ny + 0.5) * (N - 1)) * N + Math.round(((2 * nz * nx - light + 1.5) / 3) * (N - 1))];
      const k = (down ? p * W + q : q * W + p) * 4;
      px[k] = 14 + s * 238;
      px[k + 1] = 23 + s * 231;
      px[k + 2] = 19 + s * 233;
      px[k + 3] = alpha * 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** The whole tube, now. */
export function paintTube(...all: Parameters<typeof tube>) {
  const work = tube(...all);
  while (!work.next().done);
}
/** The same in small pieces between other work, so a phone never freezes over it. Returns a way to call it off. */
export function paintTubeSoon(...all: Parameters<typeof tube>) {
  const work = tube(...all);
  let timer = window.setTimeout(function some() {
    const until = performance.now() + 6;
    while (performance.now() < until) if (work.next().done) return;
    timer = window.setTimeout(some, 4);
  }, 0);
  return () => window.clearTimeout(timer);
}
