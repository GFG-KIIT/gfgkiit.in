"use client";

import { useEffect } from "react";
import { isLite } from "@/lib/lite";

/** Smooth wheel scrolling on computers. A phone already scrolls better than any script can, so there it isn't even downloaded. */
export function SmoothScroll() {
  useEffect(() => {
    if (isLite()) return;
    let gone = false;
    let stop: (() => void) | undefined;
    import("./smooth").then(({ smooth }) => { if (!gone) stop = smooth(); });
    return () => { gone = true; stop?.(); };
  }, []);
  return null;
}
