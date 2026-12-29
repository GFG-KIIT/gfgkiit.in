"use client";

import { useEffect, useRef } from "react";
import { isLite } from "@/lib/lite";

/**
 * Marks its parent with data-near while it is on a phone's screen or about to be. Anything a browser animates gets a layer of its own, and it keeps
 * that layer for as long as the animation exists, seen or not. So animations tied to the scroll only exist while data-near does.
 */
export function Near() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!isLite()) return;
    const host = ref.current!.parentElement!;
    const eye = new IntersectionObserver(([e]) => host.toggleAttribute("data-near", e.isIntersecting), { rootMargin: "25% 0px" });
    eye.observe(host);
    return () => { eye.disconnect(); host.removeAttribute("data-near"); };
  }, []);
  return <span ref={ref} hidden />;
}
