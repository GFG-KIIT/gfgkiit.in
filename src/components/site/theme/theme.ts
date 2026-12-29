import { drown, drain } from "./water";

/** Which light the studio is in. The site opens dark (the president's call); whoever turns the lights on keeps them on, on this device, in a cookie that says only that. Nobody reads it on the server. */
const COOKIE = "theme";
export const isDark = () => document.documentElement.dataset.theme === "dark";

/**
 * Runs inline in <head>, before anything is painted, so a light page never flashes dark. Turned into a string: it can't use anything from outside itself.
 * It also marks phones and tablets as data-lite: they get the metal on film and no scroll library. See src/lib/lite.ts.
 */
export function wake() {
  if (matchMedia("(pointer: coarse), (max-width: 800px)").matches) {
    document.documentElement.dataset.lite = "";
    // It can play films, and nobody asked it to save data or keep still.
    const { connection } = navigator as { connection?: { saveData?: boolean } };
    if (!connection?.saveData && "transferControlToOffscreen" in HTMLCanvasElement.prototype && "Worker" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.documentElement.dataset.film = "";
  }
  if (/(?:^|; )theme=light(?:;|$)/.test(document.cookie)) delete document.documentElement.dataset.theme;
}

const listeners = new Set<() => void>();
export function onTheme(tell: () => void) {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
}
/** The colour of the browser's own bar on phones. */
const paintBar = () => document.querySelectorAll('meta[name="theme-color"]').forEach((tag) => tag.setAttribute("content", isDark() ? "#0c120f" : "#f3f6f4"));
/** Next writes a new tag, always the dark one, with every page change. */
export function keepBar() {
  paintBar();
  const eye = new MutationObserver(paintBar);
  eye.observe(document.head, { childList: true });
  return () => eye.disconnect();
}

function set(dark: boolean) {
  if (dark) document.documentElement.dataset.theme = "dark";
  else delete document.documentElement.dataset.theme;
  document.cookie = `${COOKIE}=${dark ? "dark" : "light"}; path=/; max-age=${dark ? 0 : 31536000}; samesite=lax`;
  paintBar();
  listeners.forEach((tell) => tell());
}

let running: ViewTransition | null = null;
/** Turns the lights off or on, from a point on the screen. Without view transitions, or for someone who asked for less motion, it just happens. */
export function pourTheme(dark: boolean, x: number, y: number) {
  running?.skipTransition();
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches || document.visibilityState !== "visible") return set(dark);
  const html = document.documentElement, rim = document.createElement("div");
  rim.className = "water-rim";
  html.dataset.water = dark ? "in" : "out";
  const water = document.startViewTransition(() => { set(dark); document.body.append(rim); });
  running = water;
  water.ready.then(() => (dark ? drown : drain)(x, y, rim), () => {});
  water.finished.finally(() => {
    rim.remove();
    if (running !== water) return;
    running = null;
    delete html.dataset.water;
  });
}
