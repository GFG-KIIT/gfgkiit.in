import type { ReactNode } from "react";
import { PageFilm } from "./film/PageFilm";
import type { PageShape, ShapeName } from "./shapes";
import "./stills.css";

/** The shapes that are filmed pouring and turning, for phones. */
const filmed: string[] = ["mark", "orbit", "ticket", "people", "envelope", "frames", "steps", "lost"] satisfies PageShape[];

/**
 * A place for the site's one piece of liquid metal. The shared canvas watches for these: whichever slot is nearest the
 * middle of the screen gets the metal, which flows into `shape` and fits itself to this box. Use one or two per page.
 * Keep the box on the studio backdrop: no background on it or on the section around it. Give it a real size in CSS.
 * On phones the box holds a picture of the metal instead (stills.css), and over it a film of the same metal pouring in and turning. Both are made by scripts/stills.mjs.
 * Without WebGL the box is empty, so never put meaning in it.
 */
export function MetalSlot({ shape, className, children }: { shape: ShapeName | "hero"; className?: string; children?: ReactNode }) {
  return <div className={className} data-metal={shape} aria-hidden="true">{children}{filmed.includes(shape) && <PageFilm key={shape} shape={shape as PageShape} />}</div>;
}
