"use client";

import dynamic from "next/dynamic";

/** Three.js arrives after the page can already be read. */
export const LazyStage = dynamic(() => import("./MetalStage"), { ssr: false });
