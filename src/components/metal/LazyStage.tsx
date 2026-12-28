"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { isLite } from "@/lib/lite";
import styles from "./floor.module.css";

/** Three.js arrives after the page can already be read. */
const MetalStage = dynamic(() => import("./MetalStage"), { ssr: false });

/** The live metal on computers. Phones get the same studio floor as a plain gradient, and pictures of the metal in the page itself. */
export function LazyStage() {
  const [live, setLive] = useState(false);
  useEffect(() => { if (!isLite()) queueMicrotask(() => setLive(true)); }, []);
  return <>{live ? <MetalStage /> : <div className={styles.floor} aria-hidden="true" />}</>;
}
