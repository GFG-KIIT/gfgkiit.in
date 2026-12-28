/** Runs in the browser for the preview and on the server for the file that is kept, so the two always match. */
export type Pixels = { data: Uint8Array | Uint8ClampedArray; width: number; height: number };
export const problems = {
  busy: "This logo sits on a photo or a pattern. Use one with a plain or see-through background.",
  block: "This would show up as a plain block, because the home page draws every logo in one colour. Use the version without a box around it.",
  empty: "There's nothing to see in that file. Try another version of the logo.",
};

/**
 * The home page draws every logo as a white shape, so only what is see-through and what isn't matters.
 * A plain background is lifted off, and the empty edges are cut away so that sizes compare fairly.
 */
export function cleanLogo({ data, width, height }: Pixels): Pixels | keyof typeof problems {
  const out = Uint8ClampedArray.from(data);
  const size = width * height;
  let clear = 0;
  for (let i = 0; i < size; i++) if (out[i * 4 + 3] < 128) clear++;
  if (clear < size * 0.02) {
    const corners = [0, width - 1, size - width, size - 1].map((i) => [0, 1, 2].map((c) => out[i * 4 + c]));
    const [paper] = corners;
    const far = (r: number, g: number, b: number) => Math.max(Math.abs(r - paper[0]), Math.abs(g - paper[1]), Math.abs(b - paper[2]));
    if (corners.some(([r, g, b]) => far(r, g, b) > 24)) return "busy";
    for (let i = 0; i < size; i++) out[i * 4 + 3] = ((far(out[i * 4], out[i * 4 + 1], out[i * 4 + 2]) - 16) / 64) * 255;
  }
  let left = width, right = -1, top = height, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (out[(y * width + x) * 4 + 3] < 24) continue;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = y;
  }
  const w = right - left + 1, h = bottom - top + 1;
  if (w < 8 || h < 8) return "empty";
  const cut = new Uint8ClampedArray(w * h * 4);
  let filled = 0;
  for (let y = 0; y < h; y++) {
    const from = ((y + top) * width + left) * 4;
    cut.set(out.subarray(from, from + w * 4), y * w * 4);
  }
  for (let i = 0; i < w * h; i++) if (cut[i * 4 + 3] > 200) filled++;
  return filled > w * h * 0.9 ? "block" : { data: cut, width: w, height: h };
}
