/** In pictures per second: never slower than `pace`, and quicker by `chase` for every picture still to go. Up to picture `pour` it keeps to `pace`, however far it is sent. */
export type Speed = { pace: number; chase: number; pour?: number };
/** What the page tells a film. `to` is a picture's number, counted through all the parts, and may fall between two. */
export type Order =
  | { do: "open"; id: number; canvas: OffscreenCanvas; per: number; speed: Speed }
  | { do: "parts"; id: number; urls: string[] }
  | { do: "go"; id: number; to: number }
  | { do: "seen"; id: number; on: boolean }
  | { do: "close"; id: number };

/**
 * Plays the filmed metal. Runs in a worker, so the page can scroll however hard it likes and neither waits for the other.
 * A film is one or more files of pictures (scripts/stills.mjs). It plays towards the picture it was last sent to, faster the further that is,
 * and only holds the parts around where it is.
 */
export function player(tell: (id: number) => void) {
  type Part = { pics?: ImageBitmap[] };
  type Film = { canvas: OffscreenCanvas; c: OffscreenCanvasRenderingContext2D; urls: string[]; parts: Map<number, Part>; per: number; speed: Speed; at: number; to: number; on: boolean; drawn: number; told: boolean };
  const films = new Map<number, Film>();
  let frame = 0, last = 0;

  const drop = (f: Film, k: number) => { f.parts.get(k)?.pics?.forEach((p) => p.close()); f.parts.delete(k); };
  const read = async (f: Film, k: number) => {
    const part: Part = {};
    f.parts.set(k, part);
    try {
      const file = await (await fetch(f.urls[k])).arrayBuffer();
      const head = new DataView(file), count = head.getUint32(0, true);
      let from = 4 + count * 4;
      const pics: ImageBitmap[] = [];
      for (let i = 0; i < count; i++) {
        const size = head.getUint32(4 + i * 4, true);
        pics.push(await createImageBitmap(new Blob([new Uint8Array(file, from, size)], { type: "image/webp" })));
        from += size;
      }
      if (f.parts.get(k) !== part) return pics.forEach((p) => p.close());
      part.pics = pics;
      wake();
    } catch { if (f.parts.get(k) === part) f.parts.delete(k); /* The still picture stays. */ }
  };
  const partOf = (f: Film, at: number) => Math.min(f.urls.length - 1, Math.floor(at / f.per));
  const keep = (f: Film) => {
    const here = partOf(f, f.at), there = partOf(f, f.to);
    const low = Math.min(here, there) - 1, high = Math.max(here, there) + 1;
    for (const k of f.parts.keys()) if (k < low || k > high) drop(f, k);
    // Nearest first: what is about to be played, then what might be.
    for (const k of [here, there, here + Math.sign(there - here), there + 1, there - 1]) if (k >= 0 && k < f.urls.length && !f.parts.has(k)) read(f, k);
  };
  const pic = (f: Film, n: number) => { const k = partOf(f, n); return f.parts.get(k)?.pics?.[n - k * f.per]; };

  /** Returns whether there is more to play. */
  const step = (f: Film, dt: number) => {
    if (!f.on || !f.urls.length) return false;
    const gap = f.to - f.at;
    let next = f.at;
    if (gap) {
      // Sent far away, it skips the middle instead of racing through it.
      if (Math.abs(gap) > f.per * 2.5 && f.urls.length > 2) next = f.to - Math.sign(gap) * f.per * 1.4;
      else { const { pace, chase, pour = 0 } = f.speed, by = (f.at < pour ? pace : Math.max(pace, Math.abs(gap) * chase)) * dt; next = Math.abs(gap) <= by ? f.to : f.at + Math.sign(gap) * by; }
      const low = Math.floor(next);
      if (!pic(f, low) || (next > low && !pic(f, low + 1))) { if (partOf(f, next) !== partOf(f, f.at)) { f.at = next; keep(f); } return false; }
      f.at = next;
    }
    const low = Math.floor(f.at), a = pic(f, low), b = f.at > low ? pic(f, low + 1) : undefined;
    if (!a) return false;
    if (Math.abs(f.at - f.drawn) > 0.04 || (f.at === f.to && f.drawn !== f.at)) {
      const { c, canvas: { width: w, height: h } } = f;
      c.globalAlpha = 1;
      c.clearRect(0, 0, w, h);
      // Between two pictures it shows both, one melting into the other.
      c.drawImage(a, 0, 0, w, h);
      if (b) { c.globalAlpha = f.at - low; c.drawImage(b, 0, 0, w, h); }
      f.drawn = f.at;
      if (!f.told) { f.told = true; tell([...films].find(([, x]) => x === f)![0]); }
    }
    return f.at !== f.to;
  };
  const run = (now: number) => {
    frame = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    let more = false;
    for (const f of films.values()) more = step(f, dt) || more;
    if (more) frame = requestAnimationFrame(run); else last = 0;
  };
  const wake = () => { frame ||= requestAnimationFrame(run); };

  return (o: Order) => {
    if (o.do === "open") {
      const c = o.canvas.getContext("2d");
      if (c) films.set(o.id, { canvas: o.canvas, c, urls: [], parts: new Map(), per: o.per, speed: o.speed, at: 0, to: 0, on: false, drawn: -1, told: false });
      return;
    }
    const f = films.get(o.id);
    if (!f) return;
    if (o.do === "parts") { for (const k of [...f.parts.keys()]) drop(f, k); f.urls = o.urls; f.drawn = -1; keep(f); }
    else if (o.do === "go") { f.to = o.to; if (f.urls.length) keep(f); }
    else if (o.do === "seen") f.on = o.on;
    else { for (const k of [...f.parts.keys()]) drop(f, k); films.delete(o.id); return; }
    wake();
  };
}
