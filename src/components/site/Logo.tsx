/** The GeeksforGeeks mark, redrawn from the chapter's file. Two arcs and one bar, all strokes. viewBox 602 x 306. */
export const LOGO_BOX = { w: 602, h: 306 };
export const LOGO_ARCS = "M544.4 67.9A126 126 0 1 0 577.5 153M57.6 67.9A126 126 0 1 1 24.5 153";
export const LOGO_BAR = "M1 162H601";
export const LOGO_ARC_WIDTH = 53;
export const LOGO_BAR_WIDTH = 48;

/** Takes the colour of the text around it. Give it a title only where no text next to it says the name. */
export function Logo({ className, title }: { className?: string; title?: string }) {
  return (
    <svg className={className} viewBox={`0 0 ${LOGO_BOX.w} ${LOGO_BOX.h}`} fill="none" stroke="currentColor" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d={LOGO_ARCS} strokeWidth={LOGO_ARC_WIDTH} />
      <path d={LOGO_BAR} strokeWidth={LOGO_BAR_WIDTH} />
    </svg>
  );
}
