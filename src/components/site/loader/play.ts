type Say = (word: "live" | "open" | "done" | "plain") => void;
type Box = { w: number; h: number; dpr: number; still: boolean; small: boolean };

/**
 * Draws the pour. Runs in a worker where it can, so the page can load three.js without the metal freezing.
 * Both functions here are turned into strings, so neither can use anything from outside itself.
 */
export function paint(canvas: HTMLCanvasElement | OffscreenCanvas, box: Box, vert: string, frag: string, say: Say) {
  const { w, h, still } = box;
  const g = canvas.getContext("webgl2", { alpha: true, antialias: false, failIfMajorPerformanceCaveat: true }) as WebGL2RenderingContext | null;
  // Software rendering can't keep up. Workers get it even when they ask not to.
  if (!g || /swiftshader|llvmpipe|software|basic render/i.test(String(g.getParameter(g.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? g.RENDERER)))) return say("plain");
  const prog = g.createProgram();
  for (const [type, src] of [[g.VERTEX_SHADER, vert], [g.FRAGMENT_SHADER, frag]] as const) {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    g.attachShader(prog, s);
  }
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) return say("plain");
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(g.getAttribLocation(prog, "a"), 2, g.FLOAT, false, 0, 0);
  const u = (name: string) => g.getUniformLocation(prog, name);
  const [uC, uS, uSheet, uL, uR, uD, uB, uM, uW, uO] = ["uC", "uS", "uSheet", "uL", "uR", "uD", "uB", "uM", "uW", "uO"].map(u);

  // Sharp, but never more pixels than a laptop's own graphics can fill.
  const scale = (h > w ? Math.min(w * 0.78, 620) : Math.min(w * 0.62, 620)) / 602;
  let dpr = 1;
  const fit = (cap: number) => {
    dpr = Math.min(box.dpr, 2, Math.sqrt(cap / (w * h)));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.viewport(0, 0, canvas.width, canvas.height);
  };
  const most = box.small ? 1.1e6 : 3.2e6;
  fit(most);

  const HIT = 0.3;
  const OPEN = 1.4;
  const END = 1.9;
  const UP = 2.4;
  const DOWN = Math.PI + 0.03; // tucked in behind the end of the bar
  const clamp = (x: number) => Math.min(Math.max(x, 0), 1);
  const ease = (x: number) => { const c = clamp(x); return c * c * (3 - 2 * c); };
  /** Fast off the mark, a little too far, then home. */
  const pour = (t: number, stiff: number, swing: number) => (t <= 0 ? 0 : 1 - Math.exp(-stiff * t) * Math.cos(swing * t) * (1 - ease((t - 0.7) / 0.4)));
  const blobs = new Float32Array(40);

  const draw = (t: number) => {
    const s = t - HIT;
    const calm = 1 - ease((s - 0.68) / 0.4);
    const blob = (i: number, x: number, y: number, r: number) => blobs.set([x, y, r, 0], i * 4);
    [uL, uR].forEach((loc, side) => {
      const dir = side ? 1 : -1;
      const late = s - side * 0.025;
      const up = UP * pour(late - 0.05, 5.6, 3.9);
      const down = DOWN * pour(late - 0.03, 5.2, 3.7);
      const bar = 300 * pour(late, 7.5, 4.6);
      g.uniform3f(loc, up, down, bar);
      // Each front is led by a bead that the stroke then swallows.
      const bead = (go: number) => (late > 0.02 ? 25 + 15 * ease(late / 0.12) * (1 - go) - 40 * ease((go - 0.72) / 0.3) : 0);
      const on = (a: number): [number, number] => [dir * (150.5 - Math.cos(a) * 126), Math.sin(a) * 126];
      blob(side * 5, ...on(up), bead(up / UP));
      blob(side * 5 + 1, ...on(-down), bead(down / DOWN));
      blob(side * 5 + 2, dir * bar, -9, bead(bar / 300));
      // Spray thrown up by the landing. It falls back in.
      const f = late / (0.5 + side * 0.07);
      const fly = f > 0 && f < 1 ? 1 : 0;
      blob(side * 5 + 3, dir * (20 + 105 * f), 10 + (side ? 640 : 560) * f * (1 - f), fly * (9 - 3 * f));
      const f2 = late / 0.4;
      blob(side * 5 + 4, dir * (8 + 40 * f2), 10 + (side ? 330 : 420) * f2 * (1 - f2), f2 > 0 && f2 < 1 ? 6 : 0);
    });
    g.uniform4fv(uB, blobs);

    const fall = clamp(t / HIT);
    const top = (0.45 * h) / scale + 90;
    const speed = fall * fall;
    if (s < 0) g.uniform4f(uD, -9 + top * (1 - speed), 46, 1 + 0.5 * speed, 60 * speed);
    else {
      const flat = Math.exp(-s * 9);
      g.uniform4f(uD, -9, 46 * (1 - ease(s / 0.42)), 0.42 + 0.6 * (1 - flat) + 0.5 * Math.exp(-s * 40), 0);
    }

    const ring = s > 0 ? Math.exp(-s * 4.2) * calm : 0;
    g.uniform4f(uM, 14 + 41 * (1 - ease((s - 0.15) / 0.75)), 1 + (s > 0 ? -0.42 * Math.exp(-s * 5.5) * Math.cos(s * 13) * calm : 0), 7 * ring * ease(s / 0.15), s * 26);
    g.uniform3f(uW, Math.max(s, 0), s > 0 ? Math.exp(-s * 2.6) * ease(s / 0.05) : 0, 0.2 * ease((t - HIT * 0.55) / 0.25));
    const open = clamp((t - OPEN) / 0.42);
    const reach = Math.hypot(Math.max(w / 2, 1), h * 0.55) * 1.15;
    g.uniform2f(uO, open > 0 ? reach * dpr * open * open * (1.6 - 0.6 * open) : 0, 1 - ease((t - OPEN - 0.3) / (END - OPEN - 0.3)));
    g.uniform2f(uC, (w * dpr) / 2, canvas.height - h * 0.45 * dpr);
    g.uniform1f(uS, scale * dpr);
    g.uniform1f(uSheet, Math.hypot(w / 2, h * 0.55) * dpr);
    g.drawArrays(g.TRIANGLES, 0, 3);
  };

  // Draw the heaviest moment twice, unseen: once to warm the shader up, once to time it.
  const cost = () => {
    const from = performance.now();
    draw(0.9);
    g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
    return performance.now() - from;
  };
  cost();
  if (cost() > 30) {
    fit(1.1e6);
    cost();
    if (cost() > 100) return say("plain");
  }

  if (still) {
    draw(OPEN);
    return say("live");
  }

  let t = 0;
  let last = 0;
  let frames = 0;
  let slow = 0;
  let open = false;
  const tick = (now: number) => {
    // A long stall slows the pour down. It never skips it.
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    t += Math.min(dt, 0.042);
    if (++frames > 3 && frames < 40 && dt > 0.03 && ++slow === 6) fit(1.1e6);
    if (t >= END) {
      g.getExtension("WEBGL_lose_context")?.loseContext();
      return say("done");
    }
    draw(t);
    if (frames === 1) say("live");
    // A little early, so the page has dropped its own white before the canvas opens.
    if (t >= OPEN - 0.06 && !open) {
      open = true;
      say("open");
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Runs inline, straight after the loader's markup: before the first paint, and long before React arrives. */
export function play(draw: typeof paint, vert: string, frag: string) {
  const html = document.documentElement;
  const root = document.currentScript?.previousElementSibling as HTMLElement | null;
  if (!root) return;
  try {
    if (sessionStorage.getItem("gfg:loaded")) return;
    sessionStorage.setItem("gfg:loaded", "1");
  } catch {
    return;
  }

  // In the dark the sheet is dark, and the metal and the ripples stay as they are.
  if (html.dataset.theme === "dark") frag = frag.replace("mix(vec3(1.),vec3(.925,.949,.937)", "mix(vec3(.082,.114,.098),vec3(.047,.071,.059)").replace("mix(vec3(.55,.76,.64),vec3(.93,.98,.95)", "mix(vec3(.12,.34,.22),vec3(.06,.12,.09)");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = root.querySelector("canvas")!;
  const skips = ["pointerdown", "keydown", "wheel", "touchmove"];
  let worker: Worker | undefined;

  const announce = () => {
    // Before React has taken over there is nobody to tell, and it dislikes finding <html> changed. Screen tells them then.
    if (html.dataset.loaded || !("ready" in root.dataset)) return;
    html.dataset.loaded = "1";
    dispatchEvent(new Event("gfg:loaded"));
  };
  const finish = () => {
    if (root.dataset.state === "done") return;
    announce();
    skips.forEach((e) => removeEventListener(e, leave));
    worker?.terminate();
    root.dataset.state = "done";
    root.dispatchEvent(new Event("done"));
  };
  /** The quick way out: everything fades at once. */
  function leave() {
    if (/leave|done/.test(root!.dataset.state!)) return;
    root!.dataset.state = "leave";
    announce();
    setTimeout(finish, 240);
  }
  const hear: Say = (word) => {
    if (/plain|leave|done/.test(root.dataset.state!)) return;
    if (word === "done") return finish();
    if (word === "open") {
      root.dataset.opening = "";
      return announce();
    }
    root.dataset.state = word;
    if (word === "plain") setTimeout(leave, still ? 600 : 1150);
    else if (still) setTimeout(leave, 600);
  };

  root.dataset.state = "on";
  skips.forEach((e) => addEventListener(e, leave, { passive: true }));
  setTimeout(leave, 3200);
  // A device this busy gets the drawn mark instead.
  setTimeout(() => root.dataset.state === "on" && hear("plain"), 1300);

  const box: Box = { w: innerWidth, h: root.clientHeight, dpr: devicePixelRatio || 1, still, small: html.dataset.lite !== undefined };
  try {
    const code = `onmessage=(e)=>{if(!self.requestAnimationFrame)return postMessage("plain");(${draw})(e.data.canvas,e.data.box,e.data.vert,e.data.frag,(m)=>postMessage(m))}`;
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    worker = new Worker(url);
    worker.onmessage = (e) => hear(e.data);
    worker.onerror = () => hear("plain");
    const off = canvas.transferControlToOffscreen();
    worker.postMessage({ canvas: off, box, vert, frag }, [off]);
  } catch {
    // No workers, or no canvas in them: draw right here.
    worker?.terminate();
    draw(canvas, box, vert, frag, hear);
  }
}
