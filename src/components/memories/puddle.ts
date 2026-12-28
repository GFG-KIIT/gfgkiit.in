import { seeded } from "@/lib/motion-store";

type Point = [number, number];
/** Every outline has this many points, so CSS can pour any one of them into any other. */
const POINTS = 88;

const polygon = (points: Point[]) => `polygon(${points.map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`).join(",")})`;

const random = (seed: string) => seeded([...seed].reduce((n, c) => Math.imul(n, 31) + c.charCodeAt(0), 7));

/** Where liquid would settle: a soft-cornered pool that never comes out the same twice. Fills its box edge to edge. */
export function puddle(seed: string, state = 0) {
  const r = random(seed);
  const waves = [2, 3, 4, 5].map((n) => ({ n, size: (0.014 + r() * 0.036) / Math.sqrt(n - 1), at: r() * 6.28 + state * (0.7 + r() * 0.5) }));
  const points = Array.from({ length: POINTS }, (_, i): Point => {
    const a = (i / POINTS) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const box = (Math.abs(c) ** 3.4 + Math.abs(s) ** 3.4) ** (-1 / 3.4);
    const wobble = waves.reduce((sum, w) => sum + w.size * Math.sin(w.n * a + w.at), 1);
    return [c * box * wobble, s * box * wobble];
  });
  const fit = (k: 0 | 1) => {
    const all = points.map((p) => p[k]);
    const low = Math.min(...all);
    return (v: number) => ((v - low) / (Math.max(...all) - low)) * 100;
  };
  const x = fit(0), y = fit(1);
  return polygon(points.map((p) => [x(p[0]), y(p[1])]));
}

/** The same number of points around a rounded rectangle. */
export function sheet(width: number, height: number, radius: number) {
  const side = POINTS / 4;
  const corners: Point[] = [[width - radius, height - radius], [radius, height - radius], [radius, radius], [width - radius, radius]];
  const points = corners.flatMap(([cx, cy], k) =>
    Array.from({ length: side }, (_, i): Point => {
      const a = (k + i / (side - 1)) * (Math.PI / 2);
      return [((cx + Math.cos(a) * radius) / width) * 100, ((cy + Math.sin(a) * radius) / height) * 100];
    }),
  );
  return polygon(points);
}

/** A small drop against the left or right edge, where the next picture starts pouring from. */
export function drop(width: number, height: number, from: 1 | -1) {
  const r = Math.min(width, height) * 0.09;
  return polygon(
    Array.from({ length: POINTS }, (_, i) => {
      const a = (i / POINTS) * Math.PI * 2;
      return [(from > 0 ? 100 : 0) + ((Math.cos(a) - from * 0.6) * r * 100) / width, 50 + (Math.sin(a) * r * 100) / height];
    }),
  );
}
