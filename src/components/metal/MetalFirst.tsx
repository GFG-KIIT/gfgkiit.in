import { darkStills } from "./dark-stills";
import { MetalSlot } from "./MetalSlot";
import type { ShapeName } from "./shapes";

/** A slot at the top of a page. On phones its picture starts loading with the page and not after the stylesheet. In the dark, that is: the way the site opens. */
export function MetalFirst({ shape, className }: { shape: ShapeName; className?: string }) {
  return (
    <>
      <link rel="preload" as="image" href={darkStills[shape].src} media="(pointer: coarse), (max-width: 800px)" fetchPriority="high" />
      <MetalSlot shape={shape} className={className} />
    </>
  );
}
