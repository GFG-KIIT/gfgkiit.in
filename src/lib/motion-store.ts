/** Mutable values read once per frame by 3D scenes. Never put these in React state. */
export const motion = {
  /** Page scroll in px and its smoothed speed in px per second. */
  y: 0,
  velocity: 0,
  /** Pointer in -1..1, y up. `px`/`py` are viewport pixels. `active` is false on touch until a tap. */
  pointer: { x: 0, y: 0, px: 0, py: 0, active: false },
};

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent easing toward a target. Higher rate = snappier. */
export const damp = (from: number, to: number, rate: number, dt: number) =>
  lerp(from, to, 1 - Math.exp(-rate * dt));

/** Small seeded generator, so every visitor gets the same scene. */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
