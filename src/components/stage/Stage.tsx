"use client";

import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type RootState } from "@react-three/fiber";
import type { WebGLRenderer } from "three";
import styles from "./stage.module.css";

export type SceneOptions = { reduced: boolean; small: boolean };
export type SceneApi = {
  /** t: seconds since start, dt: seconds since last frame (clamped). Return false when nothing changed, and nothing is drawn. */
  update: (t: number, dt: number, state: RootState) => boolean | void;
  dispose: () => void;
  /** Say false while the first picture is still being made. The page's own headline stays up until then. */
  ready?: () => boolean;
};
export type SceneBuilder = (state: RootState, options: SceneOptions) => SceneApi;

type StageProps = {
  build: SceneBuilder;
  fov?: number;
  setup?: (gl: WebGLRenderer) => void;
  maxDpr?: number;
};

function Runner({ build, reduced, small, onReady }: { build: SceneBuilder; reduced: boolean; small: boolean; onReady: () => void }) {
  const get = useThree((s) => s.get);
  const api = useRef<SceneApi | null>(null);
  const frames = useRef(0);

  useEffect(() => {
    const built = build(get(), { reduced, small });
    api.current = built;
    frames.current = 0;
    return () => {
      api.current = null;
      built.dispose();
    };
  }, [build, get, reduced, small]);

  useFrame((state, delta) => {
    if (!api.current) return;
    if (api.current.update(state.clock.elapsedTime, Math.min(delta, 0.05), state) !== false) state.gl.render(state.scene, state.camera);
    if (api.current.ready?.() !== false) frames.current += 1;
    else return;
    if (frames.current === 4) onReady();
    // Priority 1: we draw, not fiber.
  }, 1);
  return null;
}

/** If WebGL dies, the page underneath is still a finished page. */
class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    document.documentElement.setAttribute("data-no-gl", "");
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function hasWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

/** One fixed canvas behind the page. It starts after the first paint and stops when the tab is hidden. */
export function Stage({ build, fov = 40, setup, maxDpr = 1.75 }: StageProps) {
  const [env, setEnv] = useState<SceneOptions | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      // Pages leave room for the canvas from the start, and close it up only when there can't be one.
      if (!hasWebGL()) return document.documentElement.setAttribute("data-no-gl", "");
      setEnv({
        reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        small: window.innerWidth < 760,
      });
    };
    const timer = window.setTimeout(start, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      // Next keeps visited pages alive but hidden. Give their canvas back, so only one ever exists.
      setEnv(null);
      setReady(false);
      document.documentElement.removeAttribute("data-no-gl");
    };
  }, []);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-gl", ready);
    return () => document.documentElement.removeAttribute("data-gl");
  }, [ready]);

  return (
    <div className={styles.stage} data-stage={ready ? "ready" : "waiting"} aria-hidden="true">
      {env && (
        <Fallback>
          <Canvas
            dpr={[1, env.small ? Math.min(maxDpr, 1.5) : maxDpr]}
            camera={{ fov, near: 0.05, far: 120, position: [0, 0, 8] }}
            gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
            onCreated={({ gl }) => setup?.(gl)}
          >
            <Runner build={build} reduced={env.reduced} small={env.small} onReady={() => setReady(true)} />
          </Canvas>
        </Fallback>
      )}
    </div>
  );
}
