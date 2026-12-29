"use client";

import { useEffect, useRef } from "react";
import { isLite } from "@/lib/lite";
import { LOGO_ARC_WIDTH } from "./Logo";
/** The top half of the mark, shaded as a chrome casting from the exact outline in Logo.tsx. */
import cast from "./mark-cast.webp";

/** Everything is in the mark's own units. Its bar, at y 162, is the surface of the pool. */
const LEVEL = 162;
const COLUMNS = 170;
const HIGHEST = 9;
/** The halves of the two arcs that lie under the surface: centre x, and which way round they run. */
const BOWLS = [150.5, 451.5];
const sunkAtRest = BOWLS.map((x) => `M${x - 126} 153a126 126 0 0 0 252 0`).join("");
/** Only a thin band at the surface moves. The bar of the mark ends at 186, and so does the band. */
const FLOOR = 186;
const surfaceAtRest = `M-3000 ${LEVEL}H4000`;
const bandAtRest = `${surfaceAtRest}V${FLOOR}H-3000Z`;
const barAtRest = `M1 ${LEVEL}H601V${FLOOR}H1Z`;

/** Bottle glass under water, from the rim in. Width as a share of the pipe, how far down the layer sits, colour. */
const glass = [[1, 0, "#2f8f5e"], [0.94, 0, "#0c4a2e"], [0.78, 0, "#083521"], [0.52, 2, "#0d4d30"], [0.3, 5, "#17704a"], [0.1, 8, "#3fa877"], [0.03, -17, "#a8dcc0"]] as const;

/** The GeeksforGeeks mark, floating on its own bar. Touch the water and it moves; leave it and the mark settles back to exact. */
export function Pool({ className }: { className?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const band = useRef<SVGPathElement>(null);
  const bar = useRef<SVGPathElement>(null);
  const line = useRef<SVGPathElement>(null);
  const sunk = useRef<SVGPathElement>(null);
  const drop = useRef<SVGCircleElement>(null);

  useEffect(() => {
    const el = svg.current!;
    const area = el.closest("footer")!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const height = new Float32Array(COLUMNS);
    const speed = new Float32Array(COLUMNS);
    let left = 0;
    let step = 1;
    let frame = 0;
    let last = 0;
    let falling: Animation | undefined;

    const measure = () => {
      const box = el.getBoundingClientRect();
      const unit = box.width / 602;
      left = -box.left / unit - 20;
      step = (window.innerWidth / unit + 40) / (COLUMNS - 1);
      return { box, unit };
    };
    const at = (x: number) => {
      const i = Math.min(Math.max((x - left) / step, 0), COLUMNS - 1.001);
      const k = Math.floor(i);
      return height[k] + (height[k + 1] - height[k]) * (i - k);
    };
    const push = (x: number, force: number, reach = 16) => {
      for (let i = 0; i < COLUMNS; i++) {
        const d = (left + i * step - x) / reach;
        if (Math.abs(d) < 3) speed[i] += force * Math.exp(-d * d);
      }
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(run); }
    };

    const draw = () => {
      let top = "";
      for (let i = 0; i < COLUMNS; i++) top += `${i ? "L" : "M"}${(left + i * step).toFixed(1)} ${(LEVEL + height[i]).toFixed(2)}`;
      line.current!.setAttribute("d", top);
      band.current!.setAttribute("d", `${top}V${FLOOR}H${left}Z`);
      let lid = "";
      for (let i = 0; i <= 80; i++) lid += `L${1 + i * 7.5} ${(LEVEL + at(1 + i * 7.5)).toFixed(2)}`;
      bar.current!.setAttribute("d", `M1 ${FLOOR}${lid}V${FLOOR}Z`);
      let d = "";
      for (const cx of BOWLS) for (let i = 0; i <= 32; i++) {
        const a = Math.PI * (1 - i / 32);
        const x = cx + Math.cos(a) * 126;
        const y = 153 + Math.sin(a) * 126;
        // Water bends what is under it by the slope of its surface, and less the deeper you look.
        const calm = Math.exp(-(y - 153) / 110);
        d += `${i ? "L" : "M"}${(x + (at(x + 7) - at(x - 7)) * 1.5 * (1.15 - calm)).toFixed(2)} ${(y + at(x) * calm).toFixed(2)}`;
      }
      sunk.current!.setAttribute("d", d);
    };
    const rest = () => {
      height.fill(0);
      speed.fill(0);
      frame = 0;
      line.current?.setAttribute("d", surfaceAtRest);
      band.current?.setAttribute("d", bandAtRest);
      bar.current?.setAttribute("d", barAtRest);
      sunk.current?.setAttribute("d", sunkAtRest);
    };
    const run = (now: number) => {
      const turns = Math.min(Math.round((now - last) / 8), 6);
      if (turns) last = now;
      let energy = 0;
      for (let n = 0; n < turns; n++) {
        for (let i = 0; i < COLUMNS; i++) {
          const a = height[Math.max(i - 1, 0)];
          const b = height[Math.min(i + 1, COLUMNS - 1)];
          speed[i] = (speed[i] + (a + b - 2 * height[i]) * 0.45 - height[i] * 0.004) * 0.966;
        }
        energy = 0;
        for (let i = 0; i < COLUMNS; i++) {
          height[i] = Math.min(Math.max(height[i] + speed[i], -HIGHEST), HIGHEST);
          energy = Math.max(energy, Math.abs(height[i]), Math.abs(speed[i]) * 4);
        }
      }
      if (turns && energy < 0.06) return rest();
      if (turns) draw();
      frame = requestAnimationFrame(run);
    };

    let px = 0;
    let py = 0;
    const move = (e: PointerEvent) => {
      const { box, unit } = measure();
      const x = (e.clientX - box.left) / unit;
      const y = (e.clientY - box.top) / unit - LEVEL;
      const travel = Math.min(Math.hypot(x - px, y - py), 40);
      const near = Math.exp(-((y / 60) ** 2));
      if (near > 0.05 && travel > 1) push(x, Math.sign(y - py || 1) * travel * 0.03 * near);
      px = x;
      py = y;
    };
    const press = (e: PointerEvent) => {
      const { box, unit } = measure();
      const near = Math.exp(-((((e.clientY - box.top) / unit - LEVEL) / 110) ** 2));
      if (near > 0.05) push((e.clientX - box.left) / unit, 3 * near, 11);
    };
    // On a phone a moving finger is scrolling. There a tap makes the waves, and so does the last drop.
    if (!isLite()) area.addEventListener("pointermove", move, { passive: true });
    area.addEventListener("pointerdown", press, { passive: true });

    // The last drop on the page falls in when the pool is first seen.
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      measure();
      const right = left + step * (COLUMNS - 1);
      const x = 602 + (right - 602) * 0.4;
      drop.current!.setAttribute("cx", String(x));
      falling = drop.current!.animate(
        [{ transform: "translateY(-190px) scale(0.92, 1.1)", opacity: 1 }, { transform: "translateY(12px) scale(0.86, 1.2)", opacity: 1 }],
        { duration: 560, delay: 250, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
      );
      falling.onfinish = () => push(x, 3.8, 11);
    }, { threshold: 0.75 });
    seen.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      falling?.cancel();
      seen.disconnect();
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerdown", press);
      rest();
    };
  }, []);

  return (
    <svg ref={svg} className={className} viewBox="0 0 602 306" fill="none" aria-hidden="true">
      <defs>
        <path id="pool-sunk" ref={sunk} d={sunkAtRest} />
        <linearGradient id="pool-deep" gradientUnits="userSpaceOnUse" x1="0" y1={LEVEL - 12} x2="0" y2={LEVEL + 150}>
          <stop stopColor="#33443b" /><stop offset="0.12" stopColor="#1a2721" /><stop offset="1" stopColor="#0f1713" />
        </linearGradient>
        <linearGradient id="pool-murk" gradientUnits="userSpaceOnUse" x1="0" y1={FLOOR} x2="0" y2="312">
          <stop stopColor="#0f1713" stopOpacity="0.1" /><stop offset="1" stopColor="#0f1713" stopOpacity="0.8" />
        </linearGradient>
        <linearGradient id="pool-bar" gradientUnits="userSpaceOnUse" x1="0" y1={LEVEL - HIGHEST} x2="0" y2={FLOOR}>
          <stop stopColor="#0f5736" /><stop offset="0.4" stopColor="#1c7d51" /><stop offset="0.52" stopColor="#3fa877" /><stop offset="0.6" stopColor="#146742" /><stop offset="0.72" stopColor="#083521" /><stop offset="0.95" stopColor="#0c4a2e" /><stop offset="0.96" stopColor="#2f8f5e" /><stop offset="1" stopColor="#2f8f5e" />
        </linearGradient>
      </defs>
      {/* Order does the work of a clip: the deep, the sunk arcs, the chrome over their tops, then the surface over the chrome. */}
      <path d={`M-3000 ${LEVEL + HIGHEST}H4000V1400H-3000Z`} fill="url(#pool-deep)" />
      {glass.map(([share, down, paint]) => <use key={share} href="#pool-sunk" y={down} stroke={paint} strokeWidth={LOGO_ARC_WIDTH * share} />)}
      <path d={`M-10 ${FLOOR}H612V320H-10Z`} fill="url(#pool-murk)" />
      <circle ref={drop} r="9" cy={LEVEL} opacity="0" fill="#2c3632" stroke="#c6d0ca" strokeWidth="4" style={{ transformBox: "fill-box", transformOrigin: "center" }} />
      <image href={cast.src} x="-6" y="-6" width="614" height="182" />
      <path ref={band} d={bandAtRest} fill="url(#pool-deep)" />
      <path ref={bar} d={barAtRest} fill="url(#pool-bar)" />
      <path ref={line} d={surfaceAtRest} stroke="#f4f8f5" strokeWidth="1.6" />
    </svg>
  );
}
