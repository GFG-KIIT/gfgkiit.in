import * as THREE from "three";
import type { SceneBuilder } from "@/components/stage/Stage";
import { clamp, damp, lerp, motion, seeded, smooth } from "@/lib/motion-store";
import { CAMERA_Z, shapes, sizeOf, view, type Shape, type ShapeName } from "./shapes";

const RADIUS = 0.19;
/** Seconds for the metal to pour from one shape into the next. */
const POUR = 1.05;

/** A studio built only to be reflected: long softboxes, black flags, one green card. */
function studio(gl: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  const geo = new THREE.PlaneGeometry(1, 1);
  const mats: THREE.Material[] = [];
  const card = (r: number, g: number, b: number, w: number, h: number, x: number, y: number, z: number) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide });
    mats.push(m);
    const mesh = new THREE.Mesh(geo, m);
    mesh.scale.set(w, h, 1);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  const dome = new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true });
  const sphere = new THREE.SphereGeometry(20, 32, 24);
  const p = sphere.attributes.position;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / 20;
    // a white room: bright above, a dark horizon, pale floor. The horizon is what makes chrome look like chrome.
    const v = h > 0.12 ? lerp(0.24, 1.2, Math.sqrt(h)) : h > -0.16 ? 0.03 : lerp(0.5, 0.2, -h);
    c.set([v * 0.96, v, v * 0.98], i * 3);
  }
  sphere.setAttribute("color", new THREE.BufferAttribute(c, 3));
  room.add(new THREE.Mesh(sphere, dome));
  card(9, 9.2, 9, 11, 2.6, 0, 9, 3);
  card(5, 5.1, 5, 1.6, 10, -9, 2, 4);
  card(3.4, 3.5, 3.5, 0.7, 9, 9, 1, 5);
  card(7, 7, 6.6, 5, 0.5, 3, 4, 10);
  card(0, 0, 0, 5.4, 11, 6.4, 0, 8);
  card(0, 0, 0, 4, 11, -5.4, 0, 9.5);
  card(0, 0, 0, 12, 1.5, 0, 5.4, 8.5);
  card(0.02, 0.55, 0.22, 7, 3, -4, -7, 5);
  card(2.6, 2.2, 1.7, 5, 1.2, 5, -5.5, -7);
  const pm = new THREE.PMREMGenerator(gl);
  const target = pm.fromScene(room, 0.012, 0.1, 60);
  pm.dispose();
  geo.dispose();
  sphere.dispose();
  dome.dispose();
  mats.forEach((m) => m.dispose());
  return target;
}

class Strand {
  readonly geometry = new THREE.BufferGeometry();
  /** Where the shape is this frame before anything disturbs it, and where the last pour began. */
  private readonly base: Float32Array;
  private readonly start: Float32Array;
  private loop = 0;
  private loopFrom = 0;
  readonly pts: Float32Array;
  private readonly push: Float32Array;
  private readonly pos: THREE.BufferAttribute;
  private readonly nor: THREE.BufferAttribute;
  private readonly a = new Float32Array(4);
  private readonly b = new Float32Array(4);

  constructor(readonly n: number, private m: number, private s: number) {
    this.base = new Float32Array(n * 4);
    this.start = new Float32Array(n * 4);
    this.pts = new Float32Array(n * 4);
    this.push = new Float32Array(n * 4); // offset and its speed, x and y
    const count = n * (m + 1);
    this.pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("position", this.pos);
    this.geometry.setAttribute("normal", this.nor);
    this.geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < m; j++) {
        const q = i * (m + 1) + j;
        idx.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1);
      }
    this.geometry.setIndex(idx);
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);
  }

  /** 1 when a shape ends where it began. */
  private loops(shape: Shape) {
    shape(0, this.s, this.a);
    shape(1, this.s, this.b);
    return Math.hypot(this.a[0] - this.b[0], this.a[1] - this.b[1], this.a[2] - this.b[2]) < 0.05 ? 1 : 0;
  }

  /** Weld the ends of a loop together, or round them off like a drop. Returns how welded they are. */
  private finish(loop: number) {
    const { n, pts } = this;
    const z = (n - 1) * 4;
    const gap = [0, 1, 2, 3].map((c) => pts[c] - pts[z + c]);
    const reach = Math.max(pts[3], pts[z + 3]) * 2;
    const left = clamp((Math.hypot(gap[0], gap[1], gap[2]) * (1 - loop)) / reach);
    const join = loop > 0 ? 1 - left * left * (3 - 2 * left) : 0;
    if (loop > 0)
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1) - 0.5;
        for (let c = 0; c < 3; c++) pts[i * 4 + c] += gap[c] * u * loop;
        pts[i * 4 + 3] += gap[3] * u * join;
      }
    if (join < 1)
      for (const dir of [1, -1]) {
        let k = dir > 0 ? 0 : z;
        const r = pts[k + 3];
        let d = 0;
        for (let i = 0; i < n / 2 && d < r; i++) {
          const round = Math.sqrt(1 - (1 - d / r) ** 2);
          pts[k + 3] *= lerp(round, 1, join);
          const q = k + dir * 4;
          d += Math.hypot(pts[q] - pts[k], pts[q + 1] - pts[k + 1], pts[q + 2] - pts[k + 2]);
          k = q;
        }
      }
    return join;
  }

  /** The next pour starts from wherever the metal is now, even halfway through the last one. */
  pour() {
    this.start.set(this.base);
    this.loopFrom = this.loop;
  }

  /** Flow toward a shape (f from 0 to 1), then let time, melt and the pointer have their way with the result. */
  update(to: Shape, f: number, melt: number, t: number, dt: number, poke: THREE.Vector3, pokeOn: number) {
    const { n, m, s, b, base, start, pts, push } = this;
    const P = this.pos.array as Float32Array;
    const N = this.nor.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      // The far end of each strand arrives a little later, like something poured.
      const local = clamp(f * 1.5 - (s ? 1 - u : u) * 0.5);
      const e = local * local * (3 - 2 * local);
      to(u, s, b);
      const k = i * 4;
      let x = (base[k] = lerp(start[k], b[0], e));
      let y = (base[k + 1] = lerp(start[k + 1], b[1], e));
      let z = (base[k + 2] = lerp(start[k + 2], b[2], e));
      const thick = (base[k + 3] = lerp(start[k + 3], b[3], e));
      const sag = Math.sin(e * Math.PI) * 0.22;
      x += Math.sin(u * 9 + t * 1.1 + s * 2) * (0.012 + sag * 0.5);
      y += Math.cos(u * 7 - t * 0.9 + s) * (0.012 + sag * 0.5) - sag * 0.4;
      z += Math.sin(u * 8 + t * 0.7) * (0.014 + sag);
      // pointer: each point is a mass on a spring
      const dx = x + push[k] - poke.x;
      const dy = y + push[k + 1] - poke.y;
      const dz = (z - poke.z) * 0.5;
      const d2 = dx * dx + dy * dy + dz * dz + 0.02;
      const force = (pokeOn * 5.2 * Math.exp(-d2 * 3.2)) / Math.sqrt(d2);
      push[k + 2] += (dx * force - push[k] * 62 - push[k + 2] * 8) * dt;
      push[k + 3] += (dy * force - push[k + 1] * 62 - push[k + 3] * 8) * dt;
      push[k] += push[k + 2] * dt;
      push[k + 1] += push[k + 3] * dt;
      pts[k] = x + push[k];
      pts[k + 1] = y + push[k + 1];
      pts[k + 2] = z;
      const r = thick * RADIUS;
      const bead = 1 + (0.035 + melt * 0.42) * Math.sin(u * 26 - t * 2.2 + s * 1.7) * (0.6 + 0.4 * Math.sin(u * 11 + t));
      pts[k + 3] = r * bead;
    }
    this.loop = lerp(this.loopFrom, this.loops(to), f);
    const join = this.finish(this.loop);
    // Parallel transport keeps the skin from twisting.
    let nx = 0, ny = 0, nz = 1;
    for (let i = 0; i < n; i++) {
      const p = (i > 0 ? i - 1 : join > 0.5 ? n - 2 : 0) * 4;
      const q = (i < n - 1 ? i + 1 : join > 0.5 ? 1 : n - 1) * 4;
      let tx = pts[q] - pts[p], ty = pts[q + 1] - pts[p + 1], tz = pts[q + 2] - pts[p + 2];
      const len = Math.hypot(tx, ty, tz) || 1;
      tx /= len; ty /= len; tz /= len;
      const dot = nx * tx + ny * ty + nz * tz;
      nx -= dot * tx; ny -= dot * ty; nz -= dot * tz;
      let nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-4) { nx = -ty; ny = tx; nz = 0; nl = Math.hypot(nx, ny) || 1; }
      nx /= nl; ny /= nl; nz /= nl;
      const bx = ty * nz - tz * ny, by = tz * nx - tx * nz, bz = tx * ny - ty * nx;
      const slope = clamp((pts[q + 3] - pts[p + 3]) / len, -4, 4);
      const k = i * 4;
      for (let j = 0; j <= m; j++) {
        const w = (j / m) * Math.PI * 2;
        const c = Math.cos(w), d = Math.sin(w);
        const ux = nx * c + bx * d, uy = ny * c + by * d, uz = nz * c + bz * d;
        const o = (i * (m + 1) + j) * 3;
        P[o] = pts[k] + ux * pts[k + 3];
        P[o + 1] = pts[k + 1] + uy * pts[k + 3];
        P[o + 2] = pts[k + 2] + uz * pts[k + 3];
        const vx = ux - tx * slope, vy = uy - ty * slope, vz = uz - tz * slope;
        const vl = Math.hypot(vx, vy, vz) || 1;
        N[o] = vx / vl; N[o + 1] = vy / vl; N[o + 2] = vz / vl;
      }
    }
    this.pos.needsUpdate = true;
    this.nor.needsUpdate = true;
  }
}

type Slot = { el: HTMLElement; name: ShapeName; hero: boolean; x: number; y: number; w: number; h: number; off: number };

/** Small drops that leave a strand while it pours, and find their way back. */
class Drops {
  readonly mesh: THREE.InstancedMesh;
  private readonly seeds: { u: number; from: number; to: number; x: number; y: number; z: number; r: number }[];
  private readonly m = new THREE.Matrix4();
  constructor(private strand: Strand, material: THREE.Material, count: number, seed: number) {
    const rand = seeded(seed);
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), material, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.seeds = Array.from({ length: count }, () => {
      const a = rand() * Math.PI * 2;
      const from = rand() * 0.32;
      return { u: 0.05 + rand() * 0.9, from, to: from + 0.42 + rand() * 0.26, x: Math.cos(a) * (0.35 + rand() * 0.75), y: Math.sin(a) * (0.3 + rand() * 0.7) + 0.2, z: (rand() - 0.3) * 0.9, r: 0.05 + rand() ** 2 * 0.1 };
    });
  }
  update(f: number, strength: number) {
    const { pts, n } = this.strand;
    this.seeds.forEach((d, i) => {
      const p = clamp((f - d.from) / (d.to - d.from));
      const out = Math.sin(p * Math.PI);
      const k = Math.round(d.u * (n - 1)) * 4;
      const r = strength * d.r * Math.sqrt(Math.max(0, out));
      const reach = out * strength;
      this.m.makeScale(r, r, r).setPosition(pts[k] + d.x * reach, pts[k + 1] + d.y * reach - out * out * 0.12, pts[k + 2] + d.z * reach);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/**
 * One piece of metal for the whole site. It looks for [data-metal] boxes on the page, goes to the one nearest the middle
 * of the screen, and pours itself into the shape that box asks for. Pages come and go; the metal stays.
 */
export const buildMetal: SceneBuilder = ({ scene, camera, gl }, { reduced, small }) => {
  const cam = camera as THREE.PerspectiveCamera;
  const root = new THREE.Group();
  const object = new THREE.Group();
  root.add(object);
  scene.add(root);
  gl.toneMapping = THREE.NeutralToneMapping;
  gl.toneMappingExposure = 1;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = THREE.PCFShadowMap;
  gl.transmissionResolutionScale = small ? 0.5 : 0.85;

  const env = studio(gl);
  scene.environment = env.texture;

  // Seamless paper: a floor that curls up into a wall.
  const paperGeo = new THREE.PlaneGeometry(60, 44, 1, 90);
  const p = paperGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) + 22;
    const R = 7;
    const flat = 16;
    let y = 0, z = 0;
    if (v < flat) z = flat - v;
    else if (v < flat + (Math.PI / 2) * R) { const a = (v - flat) / R; z = -Math.sin(a) * R; y = R - Math.cos(a) * R; }
    else { z = -R; y = R + v - flat - (Math.PI / 2) * R; }
    p.setXYZ(i, p.getX(i), y, z);
  }
  paperGeo.computeVertexNormals();
  const paperMat = new THREE.MeshStandardMaterial({ color: "#f4f8f6", roughness: 0.94, dithering: true });
  paperMat.envMap = env.texture;
  paperMat.envMapIntensity = 0.5;
  const paper = new THREE.Mesh(paperGeo, paperMat);
  paper.position.set(0, -2.7, -1);
  paper.receiveShadow = true;
  root.add(paper);

  const key = new THREE.SpotLight("#ffffff", 760, 40, 0.62, 1, 2);
  key.position.set(-3.4, 11, 5.4);
  key.target.position.set(0.2, -2.4, -1.4);
  key.castShadow = true;
  key.shadow.mapSize.set(small ? 512 : 1024, small ? 512 : 1024);
  key.shadow.radius = 9;
  key.shadow.camera.near = 4;
  key.shadow.camera.far = 24;
  key.shadow.bias = -0.002;
  key.shadow.normalBias = 0.05;
  const wash = new THREE.SpotLight("#f6fbff", 520, 60, 1.1, 1, 2);
  wash.position.set(6, 6, 8);
  wash.target.position.set(0, 5, -8);
  root.add(key, key.target, wash, wash.target);

  /** The same studio with the lights turned down: the paper goes dark, the softboxes stay in the reflections. */
  let dark: boolean | undefined;
  const light = () => {
    const now = document.documentElement.dataset.theme === "dark";
    if (now === dark) return false;
    dark = now;
    paperMat.color.set(now ? "#1b2620" : "#f4f8f6");
    paperMat.envMapIntensity = now ? 0.22 : 0.5;
    key.intensity = now ? 420 : 760;
    wash.intensity = now ? 170 : 520;
    return true;
  };

  const seg = small ? 190 : 320;
  const sides = small ? 18 : 30;
  const chrome = new Strand(seg, sides, 0);
  const glass = new Strand(seg, sides, 1);
  const chromeMat = new THREE.MeshPhysicalMaterial({ color: "#eef1ef", metalness: 1, roughness: 0.045, envMapIntensity: 1.15 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: "#ffffff", roughness: 0.02, transmission: 1, ior: 1.52, thickness: 0.62,
    attenuationColor: new THREE.Color("#0d6b34"), attenuationDistance: 0.37,
    specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.02, dispersion: small ? 0 : 0.35, envMapIntensity: 1.2,
  });
  /** Clear glass shows what is behind it, and in the dark that is nothing. So there it keeps some green of its own. */
  const tint = () => {
    glassMat.color.set(dark ? "#17854a" : "#ffffff");
    glassMat.transmission = dark ? 0.5 : 1;
  };
  light();
  tint();
  const chromeMesh = new THREE.Mesh(chrome.geometry, chromeMat);
  const glassMesh = new THREE.Mesh(glass.geometry, glassMat);
  for (const x of [chromeMesh, glassMesh]) { x.castShadow = true; x.frustumCulled = false; object.add(x); }
  const drops = reduced ? [] : [new Drops(chrome, chromeMat, small ? 6 : 11, 41), new Drops(glass, glassMat, small ? 3 : 6, 97)];
  drops.forEach((d) => object.add(d.mesh));

  // Pages are swapped and hidden underneath us, so look again now and then instead of trusting a list.
  let found: HTMLElement[] = [];
  const look = () => { found = [...document.querySelectorAll<HTMLElement>("[data-metal]")].filter((el) => el.getClientRects().length); };
  look();
  const timer = window.setInterval(look, 300);

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3(9, 9, 0);
  const poke = new THREE.Vector3(9, 9, 0);
  let slot: HTMLElement | null = null;
  let name: ShapeName = "mark";
  let f = 1;
  let first = true;
  // where the metal is, how far that is from where it should be, and how fast it's catching up
  const at = { x: 0, y: 0, s: 1 };
  const gap = { x: 0, y: 0, s: 0 };
  let px = 0, py = 0, poking = 0, flash = 0, clicked = false, free = 0, facing = 1, melt = 0, resting = false, lastSize = "";
  let wake = Infinity;
  const loaded = () => { wake = Math.min(wake, performance.now() + 650); };
  if (document.documentElement.dataset.loaded) loaded();
  window.addEventListener("gfg:loaded", loaded);
  const giveUp = window.setTimeout(loaded, 3800);

  const nearest = (H: number): Slot | null => {
    let best: Slot | null = null;
    for (const el of found) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const y = r.top + r.height / 2;
      const off = Math.abs(y - H / 2);
      if (!best || off < best.off) {
        const hero = el.dataset.metal === "hero";
        best = { el, hero, name: hero ? "mark" : (el.dataset.metal as ShapeName), x: r.left + r.width / 2, y, w: r.width, h: r.height, off };
      }
    }
    return best;
  };

  return {
    update(t, dt, state) {
      const W = state.size.width;
      const H = state.size.height;
      const seen = window.innerHeight;
      const time = reduced ? 0 : t;
      const now = nearest(seen);
      const size = `${W}x${H}`;
      const inView = now !== null && now.y + now.h * 0.75 > -40 && now.y - now.h * 0.75 < seen + 40;
      const relit = light();
      if (relit) tint();
      if (!inView && resting && size === lastSize && !relit) return false;
      lastSize = size;

      const portrait = W / H < 0.8;
      cam.fov = portrait ? 27 : 21;
      cam.position.set(0, 0, CAMERA_Z);
      cam.lookAt(0, 0, 0);
      const vh = 2 * CAMERA_Z * Math.tan((cam.fov * Math.PI) / 360);
      const unit = vh / H;
      cam.updateProjectionMatrix();
      resting = !inView;
      object.visible = inView;
      if (!now || !inView) return true;

      // --- where to be -------------------------------------------------------------
      const nat = sizeOf(now.name);
      const want = { x: (now.x - W / 2) * unit, y: (H / 2 - now.y) * unit, s: Math.min((now.w * unit) / nat.w, (now.h * unit) / nat.h) };
      if (now.el !== slot) {
        slot = now.el;
        if (!first) { gap.x = at.x - want.x; gap.y = clamp(at.y - want.y, -vh, vh); gap.s = at.s - want.s; }
      }
      if (now.name !== name || first) {
        name = shapes[now.name] ? now.name : "mark";
        chrome.pour();
        glass.pour();
        f = first || reduced ? 1 : 0;
        first = false;
      }
      const ease = reduced ? 1e4 : 5.4;
      gap.x = damp(gap.x, 0, ease, dt); gap.y = damp(gap.y, 0, ease, dt); gap.s = damp(gap.s, 0, ease, dt);
      at.x = want.x + gap.x; at.y = want.y + gap.y; at.s = Math.max(0.05, want.s + gap.s);
      f = Math.min(1, f + dt / POUR);
      const pouring = Math.sin(f * Math.PI);
      melt = damp(melt, reduced ? 0 : clamp(pouring * 0.8 + Math.hypot(gap.x, gap.y) * 0.16), 6, dt);

      // --- the hero's trick: a tangle from everywhere, the mark from one spot ----------
      let open = 1;
      if (now.hero) {
        const r = document.querySelector("[data-metal-hero]")?.getBoundingClientRect();
        const h = r ? clamp(-r.top / Math.max(1, r.height - seen)) : 0;
        open = smooth(0.02, 0.62, reduced ? Math.round(h * 2) / 2 : h);
        if (performance.now() < wake) open = 1;
      }
      free = reduced ? 1 - open : damp(free, 1 - open, now.hero && motion.y < 40 ? 2.6 : 9, dt);
      const click = now.hero && free < 0.02 && performance.now() > wake && open > 0.98;
      if (click !== clicked) {
        clicked = click;
        document.documentElement.toggleAttribute("data-clicked", click);
        if (click && !reduced) flash = 1;
      }
      flash = damp(flash, 0, 2.6, dt);

      px = damp(px, reduced ? 0 : motion.pointer.x, 3.2, dt);
      py = damp(py, reduced ? 0 : motion.pointer.y, 3.2, dt);
      // The mark only reads straight on. Everything else likes to be seen from the side.
      facing = damp(facing, name === "mark" ? 1 : 0, reduced ? 1e4 : 3.2, dt);
      const loose = 1 - facing;
      const wobble = lerp(lerp(0.05, 0.22, clamp(free)), 0.34, loose);
      object.position.set(at.x, at.y, 0);
      object.scale.setScalar(at.s);
      // The floor drops out of the way when the metal hangs low on the page.
      paper.position.y = Math.min(-2.7, at.y - (nat.h * at.s) / 2 - 0.5);
      view.scale = at.s;
      // Thicker glass is darker. Keep the green the same however large it is drawn.
      glassMat.attenuationDistance = 0.42 * at.s;
      object.rotation.set(
        Math.atan2(at.y, CAMERA_Z) * facing + free * -0.5 - py * wobble * 0.6 + loose * 0.16,
        -Math.atan2(at.x, CAMERA_Z) * facing + free * 1.72 + free * Math.sin(time * 0.35) * 0.16 + px * wobble + loose * (0.22 + Math.sin(time * 0.4) * 0.26),
        free * 0.62,
      );
      object.updateMatrixWorld();

      if (motion.pointer.active && !reduced) {
        ray.setFromCamera(state.pointer.set(motion.pointer.x, 1 - (motion.pointer.py / H) * 2), cam);
        if (ray.ray.intersectPlane(plane, hit)) object.worldToLocal(hit);
        poking = damp(poking, clicked || loose > 0.5 ? 0.6 : 1, 4, dt);
      }
      poke.lerp(hit, 1 - Math.exp(-9 * dt));

      const shape: Shape = shapes[name];
      chrome.update(shape, f, melt, time, dt, poke, poking);
      glass.update(shape, f, melt, time + 3, dt, poke, poking);
      drops.forEach((d) => d.update(f, f < 1 ? 1 : 0));

      scene.environmentRotation.set(0, (reduced ? 0 : Math.sin(t * 0.16) * 0.25) + px * 0.5 + motion.y * 0.00035 + flash * 2.4, 0);
      scene.environmentIntensity = 1 + flash * 0.7;
      return true;
    },
    dispose() {
      window.clearInterval(timer);
      window.clearTimeout(giveUp);
      window.removeEventListener("gfg:loaded", loaded);
      document.documentElement.removeAttribute("data-clicked");
      scene.remove(root);
      scene.environment = null;
      env.dispose();
      drops.forEach((d) => { d.mesh.geometry.dispose(); d.mesh.dispose(); });
      [paperGeo, paperMat, chrome.geometry, glass.geometry, chromeMat, glassMat, key, wash].forEach((x) => x.dispose());
    },
  };
};
