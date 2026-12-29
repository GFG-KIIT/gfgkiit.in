import type gsapType from "gsap";
import type { ScrollTrigger as ScrollTriggerType } from "gsap/ScrollTrigger";

/**
 * Phones and tablets. They get the same site and the same motion, made another way: the metal is filmed (src/components/metal/film), and what follows the
 * scroll is tied to it by the browser (src/lib/scrub.ts). No live 3D, no scroll library, no redrawing.
 * Decided once, in <head>, by wake() in src/components/site/theme/theme.ts. In CSS it is html[data-lite].
 */
export const isLite = () => document.documentElement.dataset.lite !== undefined;

type Kit = { gsap: typeof gsapType; ScrollTrigger: typeof ScrollTriggerType };
/** Scroll effects for computers. GSAP is only downloaded there. Returns the clean-up for useEffect. */
export function onDesktop(setup: (kit: Kit) => (() => void) | void) {
  if (isLite()) return;
  let gone = false;
  let undo: (() => void) | undefined;
  import("./scroll").then((kit) => {
    if (gone) return;
    let more: (() => void) | void;
    const all = kit.gsap.context(() => { more = setup(kit); });
    undo = () => { all.revert(); more?.(); };
  });
  return () => { gone = true; undo?.(); };
}
