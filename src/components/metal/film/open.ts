import { isDark, onTheme } from "@/components/site/theme/theme";
import type { Order, Speed } from "./reel";

type Tell = (order: Order, move?: Transferable[]) => void;
type Without<T> = T extends unknown ? Omit<T, "id"> : never;
let desk: Tell | undefined, count = 0;
const started = new Map<number, () => void>();

/** One worker plays every film on the site. */
function hire(): Tell {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<number>) => started.get(e.data)?.();
  return (order, move) => worker.postMessage(order, move ?? []);
}

type Film = { dark: string; light: string };
/**
 * Puts a film in `host`, over the still picture that is already there. It loads when the host is a screen away and plays only while it can be seen.
 * `per` is how many pictures lead from one stop to the next, `width` and `height` the size to draw at. While the film shows, the host carries data-on.
 * Phones that save data, or ask for less motion, keep the still.
 */
export function openFilm(host: HTMLElement, { parts, per, width, height, speed }: { parts: Film[]; per: number; width: number; height: number; speed: Speed }) {
  // Decided in <head>: see wake() in theme.ts.
  if (document.documentElement.dataset.film === undefined) return null;
  const id = ++count, canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  let ask: (order: Without<Order>) => void;
  try {
    const tell = (desk ??= hire()), off = canvas.transferControlToOffscreen();
    tell({ do: "open", id, canvas: off, per, speed }, [off]);
    ask = (order) => tell({ ...order, id } as Order);
  } catch { return null; }
  host.append(canvas);
  started.set(id, () => { host.dataset.on = ""; });

  let near = false;
  const load = () => { if (near) ask({ do: "parts", urls: parts.map((p) => (isDark() ? p.dark : p.light)) }); };
  const approach = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting || near) return;
    near = true;
    approach.disconnect();
    // The page itself comes first.
    if (document.readyState === "complete") load(); else addEventListener("load", load, { once: true });
  }, { rootMargin: "100% 0px" });
  approach.observe(host);
  const eye = new IntersectionObserver(([e]) => ask({ do: "seen", on: e.isIntersecting }));
  eye.observe(host);
  // Films that look the same in both lights don't start over.
  const undo = parts.some((p) => p.dark !== p.light) ? onTheme(load) : () => {};
  return {
    go: (to: number) => ask({ do: "go", to }),
    close: () => {
      undo();
      approach.disconnect(); eye.disconnect();
      removeEventListener("load", load);
      started.delete(id);
      ask({ do: "close" });
      canvas.remove();
      delete host.dataset.on;
    },
  };
}
